"""MySQL read-through service for OdontoX source-of-truth data.

Reads doctors, clinics, availability (time_slots), and appointments directly
from the OdontoX MySQL database instead of the PG agent-local copy.

Feature-flagged via AGENT_USE_MYSQL_READTHROUGH env var.
"""

from __future__ import annotations

import logging
import os
import time as _time
from contextlib import contextmanager
from datetime import date, time
from functools import wraps
from itertools import product
from math import asin, cos, radians, sin, sqrt
from typing import Any

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

_MYSQL_URL = os.getenv("MYSQL_URL", "").strip()

_engine = None
_SessionLocal = None

_cache: dict[str, tuple[float, Any]] = {}
_CACHE_TTL_S = 60
logger = logging.getLogger(__name__)


def _get_engine():
    global _engine, _SessionLocal
    if _engine is None:
        if not _MYSQL_URL:
            raise RuntimeError("MYSQL_URL is not configured for MySQL read-through")
        _engine = create_engine(_MYSQL_URL, future=True, pool_pre_ping=True, pool_size=5)
        _SessionLocal = sessionmaker(bind=_engine, autoflush=False, autocommit=False, future=True)
    return _engine


@contextmanager
def get_mysql_session():
    _get_engine()
    session = _SessionLocal()
    try:
        yield session
    finally:
        session.close()


def _cached(ttl: float = _CACHE_TTL_S):
    """Simple TTL cache decorator keyed on function name + all args."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, bypass_cache: bool = False, **kwargs):
            cache_key = f"{fn.__name__}:{args}:{sorted(kwargs.items())}"
            if not bypass_cache:
                entry = _cache.get(cache_key)
                if entry and (_time.time() - entry[0]) < ttl:
                    return entry[1]
            result = fn(*args, **kwargs)
            _cache[cache_key] = (_time.time(), result)
            return result
        return wrapper
    return decorator


# ---------------------------------------------------------------------------
# Read functions — map PG service.py interface to OdontoX MySQL schema
# ---------------------------------------------------------------------------

ROLE_DENTIST = 2  # roles table: 1=admin, 2=dentist, 3=patient


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Deterministic great-circle distance in kilometers."""
    radius_km = 6371.0088
    d_lat = radians(lat2 - lat1)
    d_lon = radians(lon2 - lon1)
    r_lat1 = radians(lat1)
    r_lat2 = radians(lat2)
    a = sin(d_lat / 2) ** 2 + cos(r_lat1) * cos(r_lat2) * sin(d_lon / 2) ** 2
    return 2 * radius_km * asin(sqrt(a))


def _safe_float(value: Any) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _round_distance(value: float | None) -> float | None:
    return round(value, 1) if value is not None else None


# ---------------------------------------------------------------------------
# Arabic-aware name resolution
# ---------------------------------------------------------------------------
# OdontoX stores doctor/clinic names in `users.full_name` and `clinics.name`
# as free-form Latin or Arabic text. Patients commonly type the Arabic-script
# form ("محمد") even when the row is stored as Latin ("mohammad sh"). A plain
# SQL LIKE cannot bridge that gap, so we expand the user query into a small
# set of candidate terms and run progressively looser matches.
#
# This is intentionally rule-based + tiny — no external transliteration lib
# is added. It covers the common Arabic-name → Latin-name overlap that the
# patient-facing flow needs.

# Per-character Arabic → Latin map. Multi-letter / ambiguous entries fall back
# to the most-common Latin spelling. Diacritics and shadda/sukun are dropped.
_ARABIC_TO_LATIN: dict[str, str] = {
    "ا": "a", "أ": "a", "إ": "i", "آ": "a",
    "ب": "b", "ت": "t", "ث": "th",
    "ج": "j", "ح": "h", "خ": "kh",
    "د": "d", "ذ": "dh",
    "ر": "r", "ز": "z",
    "س": "s", "ش": "sh",
    "ص": "s", "ض": "d", "ط": "t", "ظ": "z",
    "ع": "", "غ": "gh",
    "ف": "f", "ق": "q",
    "ك": "k", "ل": "l", "م": "m", "ن": "n",
    "ه": "h", "و": "w",
    "ي": "y", "ى": "a", "ة": "h",
    "ء": "", "ؤ": "u", "ئ": "i",
    # Diacritics → drop
    "\u064b": "", "\u064c": "", "\u064d": "", "\u064e": "", "\u064f": "",
    "\u0650": "", "\u0651": "", "\u0652": "", "\u0653": "", "\u0670": "",
}

# Per-token aliases for common Arabic given names. Each list expands the
# token into multiple Latin spellings the DB might store.
_NAME_ALIASES: dict[str, list[str]] = {
    "محمد": ["mohammad", "muhammad", "mohamed", "mohammed"],
    "احمد": ["ahmad", "ahmed"],
    "أحمد": ["ahmad", "ahmed"],
    "علي": ["ali"],
    "خالد": ["khaled", "khalid"],
    "حسن": ["hassan", "hasan"],
    "حسين": ["hussein", "hussain", "husein"],
    "يوسف": ["yousef", "youssef", "yusuf"],
    "ابراهيم": ["ibrahim", "ebrahim"],
    "إبراهيم": ["ibrahim", "ebrahim"],
    "عمر": ["omar", "umar"],
    "سامي": ["sami", "samy"],
    "ياسر": ["yaser", "yasser"],
    "كريم": ["karim", "kareem"],
    "عبدالله": ["abdullah", "abdulla", "abdallah"],
    "عبد الله": ["abdullah", "abdulla", "abdallah"],
    "فاطمة": ["fatima", "fatma"],
    "فاطمه": ["fatima", "fatma"],
    "مريم": ["maryam", "mariam"],
    "ليلى": ["layla", "laila"],
    "نور": ["noor", "nour"],
    "سارة": ["sara", "sarah"],
    "ساره": ["sara", "sarah"],
    "زينب": ["zainab", "zaynab"],
}


def _is_arabic(s: str) -> bool:
    return any("\u0600" <= ch <= "\u06ff" for ch in s)


def _transliterate_arabic(s: str) -> str:
    """Cheap char-level Arabic→Latin transliteration. Non-Arabic chars pass through."""
    out: list[str] = []
    for ch in s:
        if ch in _ARABIC_TO_LATIN:
            out.append(_ARABIC_TO_LATIN[ch])
        else:
            out.append(ch)
    # Collapse runs of whitespace introduced by dropped characters.
    return " ".join("".join(out).split())


# Specialty aliases — keys are normalized Arabic terms (diacritics-stripped,
# alif/yaa/taa-marbuta normalized), values are Latin tokens that commonly
# appear in `dentists.specialization`. Used by `find_doctors` so a user can
# search for "تقويم" / "اسنان اطفال" / "جراحة" without having to know the
# English spelling stored in the DB.
_SPECIALTY_ALIASES: dict[str, list[str]] = {
    # Pediatric
    "اسنان اطفال": ["pediatric", "pediatrics", "paediatric", "paediatrics", "pedodontic", "pedodontics", "children", "child", "kids"],
    "طبيب اطفال": ["pediatric", "pediatrics", "paediatric", "paediatrics", "pedodontic", "pedodontics", "children", "child", "kids"],
    "دكتور اطفال": ["pediatric", "pediatrics", "paediatric", "paediatrics", "pedodontic", "pedodontics", "children", "child", "kids"],
    "اطفال": ["pediatric", "pediatrics", "paediatric", "paediatrics", "pedodontic", "pedodontics", "children", "child", "kids"],
    # Orthodontic
    "تقويم": ["orthodontic", "orthodontist", "orthodontics", "braces"],
    "تقويم اسنان": ["orthodontic", "orthodontist", "braces"],
    # Surgery
    "جراحة": ["surgery", "surgeon", "oral surgery"],
    "جراحة اسنان": ["oral surgery", "oral surgeon"],
    "جراحة فم": ["oral surgery", "maxillofacial"],
    # Endodontics
    "علاج عصب": ["endodontic", "endodontics", "root canal"],
    "علاج العصب": ["endodontic", "root canal"],
    "عصب": ["endodontic", "root canal"],
    # Implant
    "زراعة": ["implant", "implants", "implantology"],
    "زراعة اسنان": ["implant", "implants"],
    # Cosmetic
    "تجميل": ["cosmetic", "aesthetic"],
    "تجميل اسنان": ["cosmetic", "aesthetic"],
    "تبييض": ["whitening", "cosmetic"],
    # Periodontics / hygiene
    "لثة": ["periodontic", "periodontics", "gum"],
    "تنظيف": ["hygiene", "hygienist", "preventive"],
    # Prosthodontics
    "تركيبات": ["prosthodontic", "prosthodontics", "crown", "bridge"],
    # Generic
    "عام": ["general"],
    "عامه": ["general"],
    "اسنان": ["dentist", "dental", "general"],
}


def _normalize_arabic(s: str) -> str:
    """Fold common Arabic letter variants (hamza forms, alif-maksura,
    taa-marbuta) so alias keys match user input regardless of spelling.

    Diacritics were already dropped by the per-character transliterator;
    here we just collapse the letter-level variants the model is most
    likely to produce. Latin input is returned unchanged."""
    if not s:
        return ""
    out = s.lower()
    out = out.replace("\u0640", "")
    out = out.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا")
    out = out.replace("ى", "ي")
    out = out.replace("ة", "ه")
    return " ".join(out.split())


# Build a normalized-key lookup so taa-marbuta / hamza / alif-maksura
# variants in either the alias map or user input collapse to the same key.
# This must happen AFTER `_normalize_arabic` is defined.
_SPECIALTY_ALIASES_NORMALIZED: dict[str, list[str]] = {
    _normalize_arabic(k): v for k, v in _SPECIALTY_ALIASES.items()
}

_SPECIALTY_CANONICAL_TERMS: dict[str, list[str]] = {
    "pediatric": [
        "pediatric", "pediatrics", "paediatric", "paediatrics",
        "pedodontic", "pedodontics", "children", "child", "kids",
        "طبيب اطفال", "دكتور اطفال", "اطفال", "الاطفال",
        "اسنان اطفال", "طب اطفال", "طب اسنان الاطفال",
    ],
    "orthodontics": [
        "orthodontic", "orthodontics", "orthodontist", "braces",
        "تقويم", "تقويم اسنان", "طبيب تقويم", "دكتور تقويم",
    ],
    "general": [
        "general", "general dentistry",
        "عام", "عامه", "طب عام", "اسنان عامه",
    ],
    "cosmetic": [
        "cosmetic", "cosmetic dentistry", "aesthetic", "whitening",
        "تجميل", "طب تجميلي", "تجميل اسنان", "تبييض",
    ],
    "endodontics": [
        "endodontic", "endodontics", "root canal",
        "عصب", "علاج عصب", "علاج العصب",
    ],
    "implants": [
        "implant", "implants", "implantology",
        "زراعه", "زراعه اسنان",
    ],
    "surgery": [
        "surgery", "surgeon", "oral surgery", "oral surgeon", "maxillofacial",
        "جراحه", "جراحه فم", "جراحه اسنان",
    ],
}

_SPECIALTY_CANONICAL_INDEX: dict[str, str] = {
    _normalize_arabic(term): canonical
    for canonical, terms in _SPECIALTY_CANONICAL_TERMS.items()
    for term in terms
}


# Clinic matching needs a slightly different candidate set than doctor names:
# users often include generic words ("عيادة", "clinic") and Arabic-script
# brand transliterations for Latin stored names ("نوفا" -> "Nova").
_CLINIC_ARABIC_STOPWORDS = {
    "عياده",
    "العياده",
    "مركز",
    "المركز",
    "مستوصف",
    "المستوصف",
    "فرع",
    "الفرع",
    "عند",
    "في",
}
_CLINIC_LATIN_STOPWORDS = {
    "clinic",
    "clinics",
    "center",
    "centre",
    "branch",
    "at",
    "the",
}
_CLINIC_TOKEN_ALIASES: dict[str, list[str]] = {
    "نوفا": ["nova"],
    "نوفه": ["nova"],
}
_CLINIC_TOKEN_ALIASES_NORMALIZED: dict[str, list[str]] = {
    _normalize_arabic(k): v for k, v in _CLINIC_TOKEN_ALIASES.items()
}


def _specialty_candidates(query: str) -> list[str]:
    """Return Latin specialty tokens implied by an Arabic specialty query.

    Tries the whole phrase first, then individual tokens. Returns an empty
    list for queries that aren't recognized as specialty terms — callers
    fall back to plain name matching.
    """
    cleaned = (query or "").strip()
    if not cleaned:
        return []

    candidates: list[str] = []
    normalized = _normalize_arabic(cleaned)

    aliases = _SPECIALTY_ALIASES_NORMALIZED.get(normalized)
    if aliases:
        for a in aliases:
            if a not in candidates:
                candidates.append(a)

    # Match compact multi-word specialty phrases inside natural questions such
    # as "شو أقرب طبيب أطفال" without requiring the caller to pre-extract the
    # exact alias phrase.
    for alias_key, alias_values in _SPECIALTY_ALIASES_NORMALIZED.items():
        if alias_key and alias_key in normalized:
            for a in alias_values:
                if a not in candidates:
                    candidates.append(a)

    # Per-token lookup so multi-word queries like "دكتور تقويم" still resolve.
    for token in normalized.split():
        token_aliases = _SPECIALTY_ALIASES_NORMALIZED.get(token)
        if token_aliases:
            for a in token_aliases:
                if a not in candidates:
                    candidates.append(a)

    return candidates


def _specialty_matches(specialization: str, specialty_terms: list[str]) -> bool:
    if not specialty_terms:
        return True
    haystack_raw = (specialization or "").lower()
    haystack_normalized = _normalize_arabic(haystack_raw)
    return any(
        term.lower() in haystack_raw or _normalize_arabic(term.lower()) in haystack_normalized
        for term in specialty_terms
    )


def canonical_specialty_from_text(text: str | None) -> str | None:
    normalized = _normalize_arabic((text or "").lower())
    if not normalized:
        return None
    for term, canonical in _SPECIALTY_CANONICAL_INDEX.items():
        if term and term in normalized:
            return canonical
    return None


def _canonical_specialty_terms(specialty: str | None) -> list[str]:
    cleaned = (specialty or "").strip()
    if not cleaned:
        return []

    canonical = cleaned if cleaned in _SPECIALTY_CANONICAL_TERMS else canonical_specialty_from_text(cleaned)
    candidates = list(_SPECIALTY_CANONICAL_TERMS.get(canonical or "", []))

    for alias in _specialty_candidates(cleaned):
        if alias not in candidates:
            candidates.append(alias)
    if cleaned and cleaned not in candidates:
        candidates.append(cleaned)

    return candidates


def _candidate_search_terms(query: str) -> list[str]:
    """Expand the user's query into search candidates the DB likely stores.

    Order of fallbacks:
      1. The original query (handles already-Latin or already-stored-as-Arabic).
      2. Per-token alias expansion for known Arabic given names (cartesian-
         product, capped to keep the DB hit count bounded).
      3. A simple character-level transliteration as a last resort.
    """
    cleaned = (query or "").strip()
    if not cleaned:
        return []

    candidates: list[str] = [cleaned]
    if _is_arabic(cleaned):
        tokens = cleaned.split()
        alias_groups: list[list[str]] = []
        for token in tokens:
            if token in _NAME_ALIASES:
                alias_groups.append(_NAME_ALIASES[token])
            else:
                tr = _transliterate_arabic(token)
                alias_groups.append([tr] if tr else [token])

        # Hard cap on combinations to avoid blow-up on long Arabic phrases.
        for combo in list(product(*alias_groups))[:8]:
            phrase = " ".join(c for c in combo if c).strip()
            if phrase and phrase not in candidates:
                candidates.append(phrase)

        full_translit = _transliterate_arabic(cleaned)
        if full_translit and full_translit not in candidates:
            candidates.append(full_translit)

    return candidates


def _clinic_candidate_search_terms(query: str) -> list[str]:
    """Expand a clinic query into deterministic, privacy-safe name candidates.

    This keeps clinic matching scoped to real clinic names while tolerating
    partial names, generic clinic words, and common Arabic transliterations of
    Latin brand names. It intentionally does not guess from unrelated words.
    """
    cleaned = (query or "").strip()
    if not cleaned:
        return []

    candidates: list[str] = []

    def add(term: str) -> None:
        normalized = " ".join((term or "").strip().split())
        if normalized and normalized not in candidates:
            candidates.append(normalized)

    add(cleaned)

    raw_tokens = cleaned.split()
    filtered_tokens: list[str] = []
    latin_alias_tokens: list[list[str]] = []
    for token in raw_tokens:
        token_clean = token.strip("،,.;:!?()[]{}\"'")
        if not token_clean:
            continue
        normalized_ar = _normalize_arabic(token_clean)
        normalized_latin = token_clean.lower()

        if normalized_ar in _CLINIC_ARABIC_STOPWORDS:
            continue
        if normalized_latin in _CLINIC_LATIN_STOPWORDS:
            continue

        filtered_tokens.append(token_clean)
        aliases = _CLINIC_TOKEN_ALIASES_NORMALIZED.get(normalized_ar)
        if aliases:
            latin_alias_tokens.append(aliases)
        elif _is_arabic(token_clean):
            translit = _transliterate_arabic(token_clean)
            latin_alias_tokens.append([translit] if translit else [])
        else:
            latin_alias_tokens.append([token_clean])

    if filtered_tokens and filtered_tokens != raw_tokens:
        add(" ".join(filtered_tokens))

    for combo in list(product(*latin_alias_tokens))[:8] if latin_alias_tokens else []:
        add(" ".join(c for c in combo if c))

    for term in _candidate_search_terms(" ".join(filtered_tokens)):
        add(term)

    return candidates


def _fuzzy_lookup(
    session: Session,
    *,
    sql_exact: str,
    sql_like: str,
    sql_token_and: str,
    token_column: str,
    candidates: list[str],
    base_params: dict[str, Any],
    map_row,
) -> Any | None:
    """Run progressively looser matches against the same row-mapper.

    `sql_token_and` must contain the literal placeholder `:WHERE_TOKENS` which
    is replaced by `LOWER(<token_column>) LIKE :tok0 AND ...` at call time.
    """
    # 1) exact case-insensitive on each candidate
    for cand in candidates:
        params = {**base_params, "name": cand}
        row = session.execute(text(sql_exact), params).fetchone()
        if row:
            return map_row(row)

    # 2) substring LIKE on each candidate
    for cand in candidates:
        params = {**base_params, "pattern": f"%{cand}%"}
        row = session.execute(text(sql_like), params).fetchone()
        if row:
            return map_row(row)

    # 3) token-AND match — every whitespace-separated piece must appear.
    #    This handles "محمد ش" → "mohammad sh" where neither token alone is
    #    unique enough to find the right row.
    for cand in candidates:
        tokens = [tok for tok in cand.split() if tok]
        if not tokens:
            continue
        where_parts: list[str] = []
        params: dict[str, Any] = {**base_params}
        for i, tok in enumerate(tokens):
            placeholder = f"tok{i}"
            where_parts.append(f"LOWER({token_column}) LIKE :{placeholder}")
            params[placeholder] = f"%{tok.lower()}%"
        sql = sql_token_and.replace(":WHERE_TOKENS", " AND ".join(where_parts))
        row = session.execute(text(sql), params).fetchone()
        if row:
            return map_row(row)

    return None


@_cached()
def list_doctors_mysql(search: str | None = None) -> list[dict]:
    """List active dentists, optionally filtered by name or specialty.

    `search` is run through both the Arabic-aware name candidate generator
    AND the specialty alias map, so queries like:
      * "محمد" / "mohammad"   → matches by name
      * "تقويم"               → matches by specialty (orthodontist)
      * "اسنان اطفال"          → matches by specialty (pediatric)
    all resolve correctly. Results are de-duplicated by user id.
    """
    cleaned = (search or "").strip()
    with get_mysql_session() as session:
        if not cleaned:
            rows = session.execute(text("""
                SELECT u.id, u.full_name, d.specialization
                FROM users u
                JOIN dentists d ON d.user_id = u.id
                WHERE u.role_id = :role AND u.is_active = 1
                ORDER BY u.full_name
            """), {"role": ROLE_DENTIST}).fetchall()
            return [
                {"id": r[0], "full_name": r[1], "specialty": r[2] or "General Dentistry"}
                for r in rows
            ]

        name_cands = _candidate_search_terms(cleaned)
        spec_cands = _specialty_candidates(cleaned)
        # Preserve order while de-duplicating so name-matches win ties first.
        all_cands = list(dict.fromkeys([*name_cands, *spec_cands]))

        seen: set[int] = set()
        results: list[dict] = []
        for cand in all_cands:
            rows = session.execute(text("""
                SELECT u.id, u.full_name, d.specialization
                FROM users u
                JOIN dentists d ON d.user_id = u.id
                WHERE u.role_id = :role AND u.is_active = 1
                  AND (
                    LOWER(u.full_name) LIKE LOWER(:pattern)
                    OR LOWER(d.specialization) LIKE LOWER(:pattern)
                  )
                ORDER BY u.full_name
            """), {"role": ROLE_DENTIST, "pattern": f"%{cand}%"}).fetchall()
            for r in rows:
                if r[0] not in seen:
                    seen.add(r[0])
                    results.append({
                        "id": r[0],
                        "full_name": r[1],
                        "specialty": r[2] or "General Dentistry",
                    })
        return results


@_cached()
def resolve_doctor_by_name_mysql(doctor_name: str) -> dict | None:
    """Find a single active dentist using Arabic-aware fuzzy matching.

    Strategy:
      * exact case-insensitive match on the canonical full_name
      * substring LIKE on the canonical full_name
      * token-AND LIKE: every token in the (transliterated/aliased) input
        must appear somewhere in full_name

    Each strategy is tried for each candidate produced by
    `_candidate_search_terms`, so an Arabic input like "محمد" expands into
    "mohammad", "muhammad", "mohamed", "mohammed" etc.
    """
    cleaned = (doctor_name or "").strip()
    if not cleaned:
        return None

    candidates = _candidate_search_terms(cleaned)

    sql_exact = """
        SELECT u.id, u.full_name, d.specialization
        FROM users u JOIN dentists d ON d.user_id = u.id
        WHERE u.role_id = :role AND u.is_active = 1
          AND LOWER(u.full_name) = LOWER(:name)
        LIMIT 1
    """
    sql_like = """
        SELECT u.id, u.full_name, d.specialization
        FROM users u JOIN dentists d ON d.user_id = u.id
        WHERE u.role_id = :role AND u.is_active = 1
          AND LOWER(u.full_name) LIKE LOWER(:pattern)
        ORDER BY CHAR_LENGTH(u.full_name) ASC
        LIMIT 1
    """
    sql_token_and = """
        SELECT u.id, u.full_name, d.specialization
        FROM users u JOIN dentists d ON d.user_id = u.id
        WHERE u.role_id = :role AND u.is_active = 1
          AND :WHERE_TOKENS
        ORDER BY CHAR_LENGTH(u.full_name) ASC
        LIMIT 1
    """

    def _map(row) -> dict:
        return {
            "id": row[0],
            "full_name": row[1],
            "specialty": row[2] or "General Dentistry",
        }

    with get_mysql_session() as session:
        return _fuzzy_lookup(
            session,
            sql_exact=sql_exact,
            sql_like=sql_like,
            sql_token_and=sql_token_and,
            token_column="u.full_name",
            candidates=candidates,
            base_params={"role": ROLE_DENTIST},
            map_row=_map,
        )


@_cached()
def list_clinics_mysql(search: str | None = None) -> list[dict]:
    """List clinics, optionally filtered by name (Arabic-aware)."""
    with get_mysql_session() as session:
        if not search or not search.strip():
            rows = session.execute(text("""
                SELECT id, name FROM clinics ORDER BY name
            """)).fetchall()
            return [{"id": r[0], "name": r[1]} for r in rows]

        # Try every candidate; deduplicate by id; preserve insertion order.
        seen_ids: set[int] = set()
        results: list[dict] = []
        for cand in _clinic_candidate_search_terms(search):
            rows = session.execute(text("""
                SELECT id, name FROM clinics
                WHERE LOWER(name) LIKE LOWER(:pattern)
                ORDER BY CHAR_LENGTH(name) ASC, name ASC
            """), {"pattern": f"%{cand}%"}).fetchall()
            for r in rows:
                cid = int(r[0])
                if cid not in seen_ids:
                    seen_ids.add(cid)
                    results.append({"id": cid, "name": r[1]})
        return results


@_cached()
def resolve_clinic_by_name_mysql(clinic_name: str) -> dict | None:
    """Find a single clinic by Arabic-aware fuzzy matching, mirroring doctor resolution."""
    cleaned = (clinic_name or "").strip()
    if not cleaned:
        return None

    candidates = _clinic_candidate_search_terms(cleaned)

    sql_exact = """
        SELECT id, name FROM clinics
        WHERE LOWER(name) = LOWER(:name)
        LIMIT 1
    """
    sql_like = """
        SELECT id, name FROM clinics
        WHERE LOWER(name) LIKE LOWER(:pattern)
        ORDER BY CHAR_LENGTH(name) ASC
        LIMIT 1
    """
    sql_token_and = """
        SELECT id, name FROM clinics
        WHERE :WHERE_TOKENS
        ORDER BY CHAR_LENGTH(name) ASC
        LIMIT 1
    """

    def _map(row) -> dict:
        return {"id": int(row[0]), "name": row[1]}

    with get_mysql_session() as session:
        return _fuzzy_lookup(
            session,
            sql_exact=sql_exact,
            sql_like=sql_like,
            sql_token_and=sql_token_and,
            token_column="name",
            candidates=candidates,
            base_params={},
            map_row=_map,
        )


@_cached()
def list_doctors_by_clinic_mysql(clinic_id: int) -> list[dict]:
    """List active dentists assigned to a specific clinic via dentists.clinic_id."""
    with get_mysql_session() as session:
        rows = session.execute(text("""
            SELECT u.id, u.full_name, d.specialization
            FROM users u
            JOIN dentists d ON d.user_id = u.id
            WHERE u.role_id = :role AND u.is_active = 1
              AND d.clinic_id = :cid
            ORDER BY u.full_name
        """), {"role": ROLE_DENTIST, "cid": int(clinic_id)}).fetchall()
        return [
            {"id": r[0], "full_name": r[1], "specialty": r[2] or "General Dentistry"}
            for r in rows
        ]


def nearest_clinics_mysql(latitude: float, longitude: float, limit: int = 5) -> list[dict]:
    """Return clinics with real coordinates ranked by distance, then rating."""
    with get_mysql_session() as session:
        rows = session.execute(text("""
            SELECT c.id, c.name, c.address_label, c.latitude, c.longitude,
                   cr.rating_average, cr.rating_count,
                   COUNT(DISTINCT d.user_id) AS doctors_count
            FROM clinics c
            LEFT JOIN dentists d ON d.clinic_id = c.id
            LEFT JOIN users u ON u.id = d.user_id AND u.role_id = :role AND u.is_active = 1
            LEFT JOIN (
                SELECT clinic_id, ROUND(AVG(rating), 2) AS rating_average, COUNT(*) AS rating_count
                FROM clinic_ratings
                GROUP BY clinic_id
            ) cr ON cr.clinic_id = c.id
            WHERE c.latitude IS NOT NULL AND c.longitude IS NOT NULL
            GROUP BY c.id, c.name, c.address_label, c.latitude, c.longitude, cr.rating_average, cr.rating_count
        """), {"role": ROLE_DENTIST}).fetchall()

    items: list[dict] = []
    for r in rows:
        lat = _safe_float(r[3])
        lon = _safe_float(r[4])
        if lat is None or lon is None:
            continue
        distance = haversine_km(latitude, longitude, lat, lon)
        items.append({
            "clinic_id": int(r[0]),
            "name": r[1],
            "address_label": r[2] or None,
            "latitude": lat,
            "longitude": lon,
            "rating_average": float(r[5]) if r[5] is not None else None,
            "rating_count": int(r[6] or 0),
            "doctors_count": int(r[7] or 0),
            "distance_km": _round_distance(distance),
            "_distance_raw": distance,
        })

    items.sort(key=lambda item: (
        item["_distance_raw"],
        -(item["rating_average"] or 0),
        -item["rating_count"],
        item["name"].lower(),
    ))
    for item in items:
        item.pop("_distance_raw", None)
    return items[: max(1, min(int(limit or 5), 10))]


def nearest_doctors_mysql(
    latitude: float,
    longitude: float,
    specialty: str | None = None,
    high_rating: bool = False,
    limit: int = 5,
) -> list[dict]:
    """Return doctors with effective real coordinates ranked deterministically."""
    specialty_terms = _canonical_specialty_terms(specialty)

    with get_mysql_session() as session:
        rows = session.execute(text("""
            SELECT u.id, u.full_name, d.specialization,
                   c.id AS clinic_id, c.name AS clinic_name,
                   CASE WHEN c.id IS NOT NULL THEN c.address_label ELSE d.address_label END AS effective_address_label,
                   CASE WHEN c.id IS NOT NULL THEN c.latitude ELSE d.latitude END AS effective_latitude,
                   CASE WHEN c.id IS NOT NULL THEN c.longitude ELSE d.longitude END AS effective_longitude,
                   dr.rating_average AS doctor_rating_average,
                   dr.rating_count AS doctor_rating_count,
                   cr.rating_average AS clinic_rating_average,
                   cr.rating_count AS clinic_rating_count,
                   ss.working_days,
                   ss.first_start_time,
                   ss.first_end_time,
                   ss.window_count
            FROM users u
            JOIN dentists d ON d.user_id = u.id
            LEFT JOIN clinics c ON c.id = d.clinic_id
            LEFT JOIN (
                SELECT dentist_id, ROUND(AVG(rating), 2) AS rating_average, COUNT(*) AS rating_count
                FROM doctor_ratings
                GROUP BY dentist_id
            ) dr ON dr.dentist_id = u.id
            LEFT JOIN (
                SELECT clinic_id, ROUND(AVG(rating), 2) AS rating_average, COUNT(*) AS rating_count
                FROM clinic_ratings
                GROUP BY clinic_id
            ) cr ON cr.clinic_id = c.id
            LEFT JOIN (
                SELECT dentist_id,
                       GROUP_CONCAT(DISTINCT day_of_week ORDER BY FIELD(day_of_week, 'sun','mon','tue','wed','thu','fri','sat')) AS working_days,
                       MIN(start_time) AS first_start_time,
                       MAX(end_time) AS first_end_time,
                       COUNT(DISTINCT CONCAT(start_time, '-', end_time)) AS window_count
                FROM schedules
                GROUP BY dentist_id
            ) ss ON ss.dentist_id = u.id
            WHERE u.role_id = :role AND u.is_active = 1
        """), {"role": ROLE_DENTIST}).fetchall()

    candidates: list[dict] = []
    for r in rows:
        lat = _safe_float(r[6])
        lon = _safe_float(r[7])
        specialization = r[2] or "General Dentistry"
        specialty_match = _specialty_matches(specialization, specialty_terms)
        doctor_rating = float(r[8]) if r[8] is not None else None
        doctor_count = int(r[9] or 0)
        start_time = str(r[13])[:5] if r[13] is not None else ""
        end_time = str(r[14])[:5] if r[14] is not None else ""
        working_hours = f"{start_time}-{end_time}" if start_time and end_time and int(r[15] or 0) <= 1 else "varies"
        has_coordinates = lat is not None and lon is not None
        distance = haversine_km(latitude, longitude, lat, lon) if has_coordinates else None
        candidates.append({
            "dentist_id": int(r[0]),
            "name": r[1],
            "specialization": specialization,
            "normalized_specialization": _normalize_arabic(specialization.lower()),
            "clinic_id": int(r[3]) if r[3] is not None else None,
            "clinic_name": r[4] or None,
            "address_label": r[5] or None,
            "latitude": lat,
            "longitude": lon,
            "has_effective_coordinates": has_coordinates,
            "rating_average": doctor_rating,
            "rating_count": doctor_count,
            "clinic_rating_average": float(r[10]) if r[10] is not None else None,
            "clinic_rating_count": int(r[11] or 0),
            "working_days": r[12] or "",
            "working_hours": working_hours,
            "distance_km": _round_distance(distance),
            "_distance_raw": distance,
            "_specialty_rank": 0 if specialty_match else 1,
        })

    specialty_items = [
        item for item in candidates
        if not specialty_terms or item["_specialty_rank"] == 0
    ]
    coordinate_items = [
        item for item in specialty_items
        if item["has_effective_coordinates"]
    ]
    items = coordinate_items
    if high_rating:
        rated_items = [item for item in items if item["rating_count"] > 0]
        if rated_items:
            items = rated_items
        items.sort(key=lambda item: (
            item["_specialty_rank"],
            item["_distance_raw"],
            -(item["rating_average"] or 0),
            -item["rating_count"],
            item["name"].lower(),
        ))
    else:
        items.sort(key=lambda item: (
            item["_specialty_rank"],
            item["_distance_raw"],
            -(item["rating_average"] or 0),
            -item["rating_count"],
            item["name"].lower(),
        ))

    if specialty_terms and high_rating:
        logger.info(
            "scheduling_proximity_specialty_diagnostics %s",
            {
                "requested_specialty_canonical": specialty,
                "specialty_terms": specialty_terms,
                "candidate_count_before_specialty": len(candidates),
                "candidate_count_after_specialty": len(specialty_items),
                "candidate_count_after_coordinates": len(coordinate_items),
                "candidate_count_after_rating": len(items),
                "top_candidates": [
                    {
                        "dentist_id": item["dentist_id"],
                        "normalized_specialization": item["normalized_specialization"],
                        "has_effective_coordinates": item["has_effective_coordinates"],
                        "rating_count": item["rating_count"],
                        "rating_average": item["rating_average"],
                    }
                    for item in items[:3]
                ],
            },
        )

    for item in items:
        item.pop("_distance_raw", None)
        item.pop("_specialty_rank", None)
        item.pop("normalized_specialization", None)
        item.pop("has_effective_coordinates", None)
    return items[: max(1, min(int(limit or 5), 10))]


def high_rated_doctors_mysql(
    specialty: str | None = None,
    limit: int = 5,
) -> list[dict]:
    """Return rated doctors first for high-rating queries that do not require location."""
    specialty_terms = _canonical_specialty_terms(specialty)

    with get_mysql_session() as session:
        rows = session.execute(text("""
            SELECT u.id, u.full_name, d.specialization,
                   c.id AS clinic_id, c.name AS clinic_name,
                   CASE WHEN c.id IS NOT NULL THEN c.address_label ELSE d.address_label END AS effective_address_label,
                   dr.rating_average AS doctor_rating_average,
                   dr.rating_count AS doctor_rating_count,
                   cr.rating_average AS clinic_rating_average,
                   cr.rating_count AS clinic_rating_count,
                   ss.working_days,
                   ss.first_start_time,
                   ss.first_end_time,
                   ss.window_count
            FROM users u
            JOIN dentists d ON d.user_id = u.id
            LEFT JOIN clinics c ON c.id = d.clinic_id
            LEFT JOIN (
                SELECT dentist_id, ROUND(AVG(rating), 2) AS rating_average, COUNT(*) AS rating_count
                FROM doctor_ratings
                GROUP BY dentist_id
            ) dr ON dr.dentist_id = u.id
            LEFT JOIN (
                SELECT clinic_id, ROUND(AVG(rating), 2) AS rating_average, COUNT(*) AS rating_count
                FROM clinic_ratings
                GROUP BY clinic_id
            ) cr ON cr.clinic_id = c.id
            LEFT JOIN (
                SELECT dentist_id,
                       GROUP_CONCAT(DISTINCT day_of_week ORDER BY FIELD(day_of_week, 'sun','mon','tue','wed','thu','fri','sat')) AS working_days,
                       MIN(start_time) AS first_start_time,
                       MAX(end_time) AS first_end_time,
                       COUNT(DISTINCT CONCAT(start_time, '-', end_time)) AS window_count
                FROM schedules
                GROUP BY dentist_id
            ) ss ON ss.dentist_id = u.id
            WHERE u.role_id = :role AND u.is_active = 1
        """), {"role": ROLE_DENTIST}).fetchall()

    items: list[dict] = []
    for r in rows:
        specialization = r[2] or "General Dentistry"
        specialty_match = _specialty_matches(specialization, specialty_terms)
        if specialty_terms and not specialty_match:
            continue

        doctor_rating = float(r[6]) if r[6] is not None else None
        doctor_count = int(r[7] or 0)
        start_time = str(r[11])[:5] if r[11] is not None else ""
        end_time = str(r[12])[:5] if r[12] is not None else ""
        working_hours = f"{start_time}-{end_time}" if start_time and end_time and int(r[13] or 0) <= 1 else "varies"
        items.append({
            "dentist_id": int(r[0]),
            "name": r[1],
            "specialization": specialization,
            "clinic_id": int(r[3]) if r[3] is not None else None,
            "clinic_name": r[4] or None,
            "address_label": r[5] or None,
            "rating_average": doctor_rating,
            "rating_count": doctor_count,
            "clinic_rating_average": float(r[8]) if r[8] is not None else None,
            "clinic_rating_count": int(r[9] or 0),
            "working_days": r[10] or "",
            "working_hours": working_hours,
            "distance_km": None,
            "_specialty_rank": 0 if specialty_match else 1,
        })

    rated_items = [item for item in items if item["rating_count"] > 0]
    if rated_items:
        items = rated_items

    items.sort(key=lambda item: (
        item["_specialty_rank"],
        -(item["rating_average"] or 0),
        -item["rating_count"],
        item["name"].lower(),
    ))
    for item in items:
        item.pop("_specialty_rank", None)
    return items[: max(1, min(int(limit or 5), 10))]


def specialty_doctor_counts_mysql(specialty: str | None) -> dict:
    """Count active doctors matching a specialty before/after coordinate filtering."""
    specialty_terms = _canonical_specialty_terms(specialty)
    if not specialty_terms:
        return {"specialty_matches": 0, "with_coordinates": 0}

    with get_mysql_session() as session:
        rows = session.execute(text("""
            SELECT d.specialization,
                   CASE WHEN c.id IS NOT NULL THEN c.latitude ELSE d.latitude END AS effective_latitude,
                   CASE WHEN c.id IS NOT NULL THEN c.longitude ELSE d.longitude END AS effective_longitude
            FROM users u
            JOIN dentists d ON d.user_id = u.id
            LEFT JOIN clinics c ON c.id = d.clinic_id
            WHERE u.role_id = :role AND u.is_active = 1
        """), {"role": ROLE_DENTIST}).fetchall()

    specialty_matches = 0
    with_coordinates = 0
    for row in rows:
        if not _specialty_matches(row[0] or "General Dentistry", specialty_terms):
            continue
        specialty_matches += 1
        if _safe_float(row[1]) is not None and _safe_float(row[2]) is not None:
            with_coordinates += 1

    return {
        "specialty_matches": specialty_matches,
        "with_coordinates": with_coordinates,
    }


@_cached()
def get_doctor_profile_mysql(doctor_id: int) -> dict | None:
    """Get doctor bio, specialty, clinic, and weekly schedule.

    The weekly_schedule list is what powers the inline DoctorCard's "working
    days/hours" display AND the calendar's working-day filter. Each entry
    uses the same 3-letter ENUM as `schedules.day_of_week` so the frontend
    can match it directly to `Date.getDay()`-derived codes.
    """
    with get_mysql_session() as session:
        row = session.execute(text("""
            SELECT u.id, u.full_name, d.specialization, d.bio,
                   c.id AS clinic_id, c.name AS clinic_name,
                   u.profile_image_url,
                   CASE WHEN c.id IS NOT NULL THEN c.address_label ELSE d.address_label END AS effective_address_label,
                   dr.rating_average AS doctor_rating_average,
                   dr.rating_count AS doctor_rating_count,
                   cr.rating_average AS clinic_rating_average,
                   cr.rating_count AS clinic_rating_count
            FROM users u
            JOIN dentists d ON d.user_id = u.id
            LEFT JOIN clinics c ON c.id = d.clinic_id
            LEFT JOIN (
                SELECT dentist_id, ROUND(AVG(rating), 2) AS rating_average, COUNT(*) AS rating_count
                FROM doctor_ratings
                GROUP BY dentist_id
            ) dr ON dr.dentist_id = u.id
            LEFT JOIN (
                SELECT clinic_id, ROUND(AVG(rating), 2) AS rating_average, COUNT(*) AS rating_count
                FROM clinic_ratings
                GROUP BY clinic_id
            ) cr ON cr.clinic_id = c.id
            WHERE u.id = :did AND u.role_id = :role AND u.is_active = 1
        """), {"did": doctor_id, "role": ROLE_DENTIST}).fetchone()

        if not row:
            return None

        # Pull weekly schedule. break_start_time/break_end_time were added
        # by the admin-schedule-creation fix; older snapshots without those
        # columns will throw and we fall back to a slim payload so the
        # agent can still answer profile questions.
        try:
            schedule_rows = session.execute(text("""
                SELECT s.day_of_week, s.start_time, s.end_time,
                       s.slot_duration, s.break_duration,
                       s.break_start_time, s.break_end_time,
                       c2.id AS s_clinic_id, c2.name AS s_clinic_name
                FROM schedules s
                LEFT JOIN clinics c2 ON c2.id = s.clinic_id
                WHERE s.dentist_id = :did
                ORDER BY FIELD(s.day_of_week,
                               'mon','tue','wed','thu','fri','sat','sun')
            """), {"did": doctor_id}).fetchall()
        except Exception:
            schedule_rows = []

        def _fmt_time(value) -> str | None:
            if value is None:
                return None
            if hasattr(value, "strftime"):
                return value.strftime("%H:%M")
            return str(value)[:5]

        weekly_schedule = []
        for r in schedule_rows:
            weekly_schedule.append({
                "day": r[0],
                "start_time": _fmt_time(r[1]),
                "end_time": _fmt_time(r[2]),
                "slot_minutes": int(r[3]) if r[3] is not None else None,
                "break_minutes": int(r[4]) if r[4] is not None else None,
                "break_start_time": _fmt_time(r[5]),
                "break_end_time": _fmt_time(r[6]),
                "clinic": (
                    {"id": int(r[7]), "name": r[8]} if r[7] else None
                ),
            })

        return {
            "id": row[0],
            "full_name": row[1],
            "specialty": row[2] or "General Dentistry",
            "biography": row[3] or "",
            "clinic": {
                "id": row[4],
                "name": row[5],
                "address_label": row[7] or None,
                "rating_average": float(row[10]) if row[10] is not None else None,
                "rating_count": int(row[11] or 0),
            } if row[4] else None,
            "profile_image_url": row[6] or None,
            "address_label": row[7] or None,
            "rating_average": float(row[8]) if row[8] is not None else None,
            "rating_count": int(row[9] or 0),
            "weekly_schedule": weekly_schedule,
        }


def get_doctor_availability_mysql(doctor_id: int, target_date: date) -> dict:
    """Get available/booked time slots for a doctor on a specific date. Always bypasses cache."""
    from .scheduler import format_time_hhmm, weekday_label_ar, date_to_weekday_index

    with get_mysql_session() as session:
        # Verify doctor exists
        doc = session.execute(text("""
            SELECT u.id, u.full_name FROM users u
            WHERE u.id = :did AND u.role_id = :role AND u.is_active = 1
        """), {"did": doctor_id, "role": ROLE_DENTIST}).fetchone()

        if not doc:
            return {"ok": False, "message": "الطبيب غير موجود", "slots": []}

        # Get all time_slots for this doctor on this date
        slots = session.execute(text("""
            SELECT ts.id, ts.start_time, ts.end_time, ts.status, ts.patient_id,
                   ts.clinic_id, c.name AS clinic_name, ts.type
            FROM time_slots ts
            LEFT JOIN clinics c ON c.id = ts.clinic_id
            WHERE ts.dentist_id = :did AND ts.slot_date = :sdate
              AND ts.type = 'appointment'
            ORDER BY ts.start_time
        """), {"did": doctor_id, "sdate": str(target_date)}).fetchall()

        if not slots:
            return {
                "ok": True,
                "doctor_id": doc[0],
                "doctor_name": doc[1],
                "date": str(target_date),
                "weekday_ar": weekday_label_ar(date_to_weekday_index(target_date)),
                "clinic": None,
                "slots": [],
                "message": "لا يوجد مواعيد متاحة للطبيب في هذا اليوم",
            }

        clinic_info = None
        slots_payload = []
        for s in slots:
            slot_id, start_t, end_t, status, patient_id, clinic_id, clinic_name, slot_type = s
            if clinic_info is None and clinic_id:
                clinic_info = {"id": clinic_id, "name": clinic_name}

            start_str = start_t.strftime("%H:%M") if hasattr(start_t, "strftime") else str(start_t)[:5]
            slots_payload.append({
                "slot_id": slot_id,
                "time": start_str,
                "status": status,
                "patient_id": patient_id,
            })

        return {
            "ok": True,
            "doctor_id": doc[0],
            "doctor_name": doc[1],
            "date": str(target_date),
            "weekday_ar": weekday_label_ar(date_to_weekday_index(target_date)),
            "clinic": clinic_info,
            "slots": slots_payload,
            "message": "تم تحميل المواعيد بنجاح",
        }


@_cached()
def get_patient_bookings_mysql(patient_phone: str) -> dict:
    """Get all booked/confirmed appointments for a patient by phone."""
    with get_mysql_session() as session:
        rows = session.execute(text("""
            SELECT a.id, a.status, ts.slot_date, ts.start_time, ts.end_time,
                   doc.full_name AS doctor_name, d.specialization,
                   c.name AS clinic_name, pat.full_name AS patient_name, pat.phone
            FROM appointments a
            JOIN time_slots ts ON ts.id = a.slot_id
            JOIN users doc ON doc.id = a.dentist_id
            JOIN dentists d ON d.user_id = doc.id
            LEFT JOIN clinics c ON c.id = ts.clinic_id
            JOIN users pat ON pat.id = a.patient_id
            WHERE pat.phone = :phone AND a.status IN ('confirmed', 'completed')
            ORDER BY ts.slot_date, ts.start_time
        """), {"phone": patient_phone.strip()}).fetchall()

        items = []
        for r in rows:
            start_str = r[3].strftime("%H:%M") if hasattr(r[3], "strftime") else str(r[3])[:5]
            items.append({
                "booking_id": r[0],
                "status": r[1],
                "date": str(r[2]),
                "time": start_str,
                "doctor_name": r[5],
                "specialty": r[6] or "General Dentistry",
                "clinic_name": r[7],
                "patient_name": r[8],
                "patient_phone": r[9],
            })

        return {
            "ok": True,
            "total": len(items),
            "bookings": items,
            "message": "تم جلب المواعيد بنجاح" if items else "لا يوجد مواعيد محجوزة لهذا المستخدم",
        }
