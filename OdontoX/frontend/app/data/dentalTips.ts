import rawDentalTips from "./dentalTips.json";

export type DentalTip = {
  minAge: number;
  maxAge: number;
  text: string;
};

export const dentalTips = rawDentalTips as DentalTip[];

const FALLBACK_TIP =
  "Add your date of birth in your profile to receive a more personalized dental care tip. For now, brush twice daily, floss once daily, and keep routine dental checkups.";

export function getAgeFromDateOfBirth(dateOfBirth?: string | null) {
  if (!dateOfBirth) {
    return null;
  }

  const birthDate = new Date(dateOfBirth);
  if (Number.isNaN(birthDate.getTime())) {
    return null;
  }

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDelta = today.getMonth() - birthDate.getMonth();

  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < birthDate.getDate())) {
    age -= 1;
  }

  return age;
}

export function getDentalTip(dateOfBirth?: string | null) {
  const age = getAgeFromDateOfBirth(dateOfBirth);

  if (!age) {
    return FALLBACK_TIP;
  }

  return (
    dentalTips.find((tip) => age >= tip.minAge && age <= tip.maxAge)?.text ||
    dentalTips[2].text
  );
}

function getDaySeed(date: Date) {
  // Local calendar day seed (YYYYMMDD) so the tip changes once per day.
  return (
    date.getFullYear() * 10000 +
    (date.getMonth() + 1) * 100 +
    date.getDate()
  );
}

export function getDailyDentalTip(dateOfBirth?: string | null, now = new Date()) {
  if (!Array.isArray(dentalTips) || dentalTips.length === 0) {
    return FALLBACK_TIP;
  }

  const age = getAgeFromDateOfBirth(dateOfBirth);
  const daySeed = getDaySeed(now);

  // If age is known, use age-matching tips first. If none match, fall back to
  // the full list. Using modulo with the day seed guarantees deterministic
  // daily rotation (same tip all day, different tip next day).
  const ageMatchedTips =
    age == null
      ? []
      : dentalTips.filter((tip) => age >= tip.minAge && age <= tip.maxAge);

  const pool = ageMatchedTips.length > 0 ? ageMatchedTips : dentalTips;
  return pool[daySeed % pool.length]?.text || FALLBACK_TIP;
}
