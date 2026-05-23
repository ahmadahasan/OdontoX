import unittest
from contextlib import contextmanager
from unittest.mock import patch

from python_ai_gateway.doctor_agent import agent
from python_ai_gateway.doctor_agent import mysql_read
from python_ai_gateway.doctor_agent.mysql_read import (
    canonical_specialty_from_text,
    _specialty_candidates,
    haversine_km,
    high_rated_doctors_mysql,
    nearest_doctors_mysql,
)


class ProximityHelperTests(unittest.TestCase):
    def test_haversine_zero_for_same_point(self):
        self.assertEqual(round(haversine_km(31.9539, 35.9106, 31.9539, 35.9106), 3), 0)

    def test_haversine_known_amman_short_distance(self):
        distance = haversine_km(31.9539, 35.9106, 31.9639, 35.9106)
        self.assertGreater(distance, 1.0)
        self.assertLess(distance, 1.2)

    def test_nearest_doctors_sort_nearest_first_and_include_distance(self):
        rows = [
            self._doctor_row(1, "Dr. Far", "General Dentistry", 0.20, 0.0, 5.0, 4),
            self._doctor_row(2, "Dr. Near", "General Dentistry", 0.01, 0.0, 4.0, 1),
        ]
        with patch.object(mysql_read, "get_mysql_session", self._fake_session(rows)):
            doctors = nearest_doctors_mysql(0.0, 0.0)

        self.assertEqual([d["name"] for d in doctors], ["Dr. Near", "Dr. Far"])
        self.assertIsInstance(doctors[0]["distance_km"], float)
        self.assertLess(doctors[0]["distance_km"], doctors[1]["distance_km"])

    def test_arabic_pediatric_specialty_normalization(self):
        candidates = _specialty_candidates("شو أقرب طبيب أطفال قريب مني وعالي التقييم؟")
        self.assertIn("pediatric", candidates)
        self.assertIn("pedodontics", candidates)
        self.assertIn("اطفال", mysql_read._canonical_specialty_terms("pediatric"))

    def test_specialty_canonicalization_arabic_and_english(self):
        self.assertEqual(canonical_specialty_from_text("بدي طبيب تقويم قريب مني"), "orthodontics")
        self.assertEqual(canonical_specialty_from_text("orthodontist near me"), "orthodontics")
        self.assertEqual(canonical_specialty_from_text("طب أسنان الأطفال"), "pediatric")
        self.assertEqual(canonical_specialty_from_text("general dentistry"), "general")
        self.assertEqual(canonical_specialty_from_text("طب تجميلي"), "cosmetic")
        self.assertEqual(canonical_specialty_from_text("root canal"), "endodontics")
        self.assertEqual(canonical_specialty_from_text("زراعة اسنان"), "implants")
        self.assertEqual(canonical_specialty_from_text("oral surgery"), "surgery")

    def test_nearest_pediatric_doctor_matches_effective_clinic_coordinates(self):
        rows = [
            self._doctor_row(1, "Dr. General", "General Dentistry", 0.01, 0.0, 5.0, 5),
            self._doctor_row(2, "Dr. Ahmad Dagahmeen", "طبيب اطفال", 0.02, 0.0, 5.0, 1),
        ]
        with patch.object(mysql_read, "get_mysql_session", self._fake_session(rows)):
            doctors = nearest_doctors_mysql(0.0, 0.0, specialty="طبيب أطفال", high_rating=True)

        self.assertEqual(len(doctors), 1)
        self.assertEqual(doctors[0]["name"], "Dr. Ahmad Dagahmeen")
        self.assertEqual(doctors[0]["clinic_name"], "Clinic 2")
        self.assertIsNotNone(doctors[0]["distance_km"])

    def test_explicit_orthodontic_specialty_does_not_fallback_to_unrelated_doctors(self):
        rows = [
            self._doctor_row(1, "Dr. Pediatric", "طبيب اطفال", 0.01, 0.0, 5.0, 5),
            self._doctor_row(2, "Dr. General", "General Dentistry", 0.02, 0.0, 5.0, 5),
            self._doctor_row(3, "Dr. Ortho", "تقويم اسنان", 0.03, 0.0, 4.0, 1),
        ]
        with patch.object(mysql_read, "get_mysql_session", self._fake_session(rows)):
            doctors = nearest_doctors_mysql(0.0, 0.0, specialty="orthodontics")

        self.assertEqual([d["name"] for d in doctors], ["Dr. Ortho"])

    def test_explicit_specialty_with_no_coordinates_returns_empty_not_unrelated(self):
        rows = [
            self._doctor_row(1, "Dr. Ortho", "تقويم اسنان", None, None, 4.0, 1),
            self._doctor_row(2, "Dr. Nearby General", "General Dentistry", 0.01, 0.0, 5.0, 5),
        ]
        with patch.object(mysql_read, "get_mysql_session", self._fake_session(rows)):
            doctors = nearest_doctors_mysql(0.0, 0.0, specialty="orthodontics")
        with patch.object(mysql_read, "get_mysql_session", self._fake_session([
            ("تقويم اسنان", None, None),
            ("General Dentistry", 0.01, 0.0),
        ])):
            counts = mysql_read.specialty_doctor_counts_mysql("orthodontics")

        self.assertEqual(doctors, [])
        self.assertEqual(counts, {"specialty_matches": 1, "with_coordinates": 0})

    def test_agent_no_coordinate_specialty_message_does_not_fallback(self):
        with patch.object(agent, "AGENT_USE_MYSQL_READTHROUGH", True), patch.object(
            agent,
            "nearest_doctors_mysql",
            return_value=[],
        ), patch.object(
            agent,
            "specialty_doctor_counts_mysql",
            return_value={"specialty_matches": 1, "with_coordinates": 0},
        ):
            reply = agent._handle_proximity_query(
                "بدي طبيب تقويم قريب مني",
                {"latitude": 31.9539, "longitude": 35.9106},
            )

        self.assertEqual(reply, "We have doctors for this specialty, but none have listed locations yet.")

    def test_high_rated_doctors_exclude_unrated_when_rated_exist(self):
        rows = [
            self._rated_row(1, "Dr. Unrated", "General Dentistry", None, 0),
            self._rated_row(2, "Dr. Rated Lower", "General Dentistry", 4.5, 10),
            self._rated_row(3, "Dr. Rated Higher", "General Dentistry", 5.0, 1),
        ]
        with patch.object(mysql_read, "get_mysql_session", self._fake_session(rows)):
            doctors = high_rated_doctors_mysql()

        self.assertEqual([d["name"] for d in doctors], ["Dr. Rated Higher", "Dr. Rated Lower"])
        self.assertTrue(all(d["rating_count"] > 0 for d in doctors))

    def test_high_rating_with_specialty_filters_before_rating_sort(self):
        rows = [
            self._rated_row(1, "Dr. Cosmetic Unrated", "Cosmetic Dentistry", None, 0),
            self._rated_row(2, "Dr. Cosmetic Rated", "طب تجميلي", 4.8, 2),
            self._rated_row(3, "Dr. General Rated", "General Dentistry", 5.0, 10),
        ]
        with patch.object(mysql_read, "get_mysql_session", self._fake_session(rows)):
            doctors = high_rated_doctors_mysql(specialty="cosmetic")

        self.assertEqual([d["name"] for d in doctors], ["Dr. Cosmetic Rated"])

    def test_high_rating_without_location_does_not_request_location(self):
        with patch.object(agent, "AGENT_USE_MYSQL_READTHROUGH", True), patch.object(
            agent,
            "high_rated_doctors_mysql",
            return_value=[{
                "dentist_id": 7,
                "name": "Dr. Rated",
                "specialization": "General Dentistry",
                "clinic_name": "Nova Dent",
                "rating_average": 5.0,
                "rating_count": 2,
                "clinic_rating_average": None,
                "clinic_rating_count": 0,
                "address_label": "Amman",
                "distance_km": None,
                "working_days": "mon",
                "working_hours": "09:00-17:00",
            }],
        ):
            reply = agent._handle_proximity_query("بدي طبيب عالي التقييم", None)

        self.assertIn("[[DOCTOR_CARD", reply)
        self.assertNotIn("LOCATION_REQUEST", reply)

    def test_high_rating_without_rated_matches_has_clear_fallback_message(self):
        with patch.object(agent, "AGENT_USE_MYSQL_READTHROUGH", True), patch.object(
            agent,
            "high_rated_doctors_mysql",
            return_value=[{
                "dentist_id": 7,
                "name": "Dr. Unrated",
                "specialization": "General Dentistry",
                "clinic_name": "Nova Dent",
                "rating_average": None,
                "rating_count": 0,
                "clinic_rating_average": None,
                "clinic_rating_count": 0,
                "address_label": "Amman",
                "distance_km": None,
                "working_days": "mon",
                "working_hours": "09:00-17:00",
            }],
        ):
            reply = agent._handle_proximity_query("بدي طبيب عالي التقييم", None)

        self.assertIn("No patient-rated doctors matched yet", reply)
        self.assertIn("[[DOCTOR_CARD", reply)

    def test_followup_nearest_doctor_reuses_supplied_location(self):
        with patch.object(agent, "AGENT_USE_MYSQL_READTHROUGH", True), patch.object(
            agent,
            "nearest_doctors_mysql",
            return_value=[{
                "dentist_id": 8,
                "name": "Dr. Near",
                "specialization": "General Dentistry",
                "clinic_name": "Nova Dent",
                "rating_average": 4.8,
                "rating_count": 3,
                "clinic_rating_average": None,
                "clinic_rating_count": 0,
                "address_label": "Amman",
                "distance_km": 1.2,
                "working_days": "mon",
                "working_hours": "09:00-17:00",
            }],
        ):
            reply = agent._handle_proximity_query(
                "طيب شو أقرب طبيب من موقعي؟",
                {"latitude": 31.9539, "longitude": 35.9106},
            )

        self.assertIn('distance_km="1.2"', reply)
        self.assertNotIn("LOCATION_REQUEST", reply)

    @staticmethod
    def _doctor_row(doctor_id, name, specialty, lat, lon, rating_average, rating_count):
        return (
            doctor_id,
            name,
            specialty,
            doctor_id,
            f"Clinic {doctor_id}",
            f"Address {doctor_id}",
            lat,
            lon,
            rating_average,
            rating_count,
            None,
            0,
            "mon,tue",
            "09:00:00",
            "17:00:00",
            1,
        )

    @staticmethod
    def _rated_row(doctor_id, name, specialty, rating_average, rating_count):
        return (
            doctor_id,
            name,
            specialty,
            doctor_id,
            f"Clinic {doctor_id}",
            f"Address {doctor_id}",
            rating_average,
            rating_count,
            None,
            0,
            "mon,tue",
            "09:00:00",
            "17:00:00",
            1,
        )

    @staticmethod
    def _fake_session(rows):
        class FakeResult:
            def fetchall(self):
                return rows

        class FakeSession:
            def execute(self, *_args, **_kwargs):
                return FakeResult()

        @contextmanager
        def fake_context():
            yield FakeSession()

        return fake_context


if __name__ == "__main__":
    unittest.main()
