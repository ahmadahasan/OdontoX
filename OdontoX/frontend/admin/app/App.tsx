import { Navigate, Routes, Route } from 'react-router';
import { AdminLayout } from './components/AdminLayout';
import { Dashboard } from './components/Dashboard';
import { SearchPage } from './components/SearchPage';
import { ClinicsPage } from './components/ClinicsPage';
import { ClinicDetailPage } from './components/ClinicDetailPage';
import { PatientsPage } from './components/PatientsPage';
import { DoctorOnboarding } from './components/DoctorOnboarding';
import { TimeslotManagement } from './components/TimeslotManagement';
import { AdminLoginPage } from './components/AdminLoginPage';

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<AdminLoginPage />} />
      <Route path="onboarding/doctor" element={<DoctorOnboarding />} />
      <Route element={<AdminLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="clinics" element={<ClinicsPage />} />
        <Route path="clinics/:clinicId" element={<ClinicDetailPage />} />
        <Route path="clinics/:clinicId/timeslots" element={<TimeslotManagement />} />
        <Route path="patients" element={<PatientsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}
