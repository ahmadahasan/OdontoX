import rawDentalTips from "./dentalTips.json";

export type DentalTip = {
  minAge: number;
  maxAge: number;
  text: string;
};

export const dentalTips = rawDentalTips as DentalTip[];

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
    return "Add your date of birth in your profile to receive a more personalized dental care tip. For now, brush twice daily, floss once daily, and keep routine dental checkups.";
  }

  return (
    dentalTips.find((tip) => age >= tip.minAge && age <= tip.maxAge)?.text ||
    dentalTips[2].text
  );
}
