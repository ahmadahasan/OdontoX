export type CountryPhoneRule = {
  country: string;
  iso2: string;
  dialCode: string;
  localLength?: number;
  allowedPrefixes?: string[];
  example: string;
};

export type ParsedPhoneValue = {
  country: CountryPhoneRule;
  localNumber: string;
};

export type PhoneValidationResult = ParsedPhoneValue & {
  valid: boolean;
  value: string;
  message: string;
};

export const COUNTRY_PHONE_RULES: CountryPhoneRule[] = [
  { country: "Jordan", iso2: "JO", dialCode: "+962", localLength: 10, allowedPrefixes: ["077", "078", "079"], example: "0784521369" },
  { country: "Saudi Arabia", iso2: "SA", dialCode: "+966", localLength: 9, allowedPrefixes: ["5"], example: "501234567" },
  { country: "United Arab Emirates", iso2: "AE", dialCode: "+971", localLength: 9, allowedPrefixes: ["5"], example: "501234567" },
  { country: "Qatar", iso2: "QA", dialCode: "+974", localLength: 8, allowedPrefixes: ["3", "5", "6", "7"], example: "33123456" },
  { country: "Kuwait", iso2: "KW", dialCode: "+965", localLength: 8, allowedPrefixes: ["5", "6", "9"], example: "51234567" },
  { country: "Bahrain", iso2: "BH", dialCode: "+973", localLength: 8, allowedPrefixes: ["3"], example: "36123456" },
  { country: "Oman", iso2: "OM", dialCode: "+968", localLength: 8, allowedPrefixes: ["7", "9"], example: "92123456" },
  { country: "Palestine", iso2: "PS", dialCode: "+970", localLength: 9, allowedPrefixes: ["56", "59"], example: "591234567" },
  { country: "Egypt", iso2: "EG", dialCode: "+20", localLength: 10, allowedPrefixes: ["10", "11", "12", "15"], example: "1012345678" },
  { country: "Iraq", iso2: "IQ", dialCode: "+964", localLength: 10, allowedPrefixes: ["7"], example: "7712345678" },
  { country: "Syria", iso2: "SY", dialCode: "+963", localLength: 9, allowedPrefixes: ["9"], example: "931234567" },
  { country: "Lebanon", iso2: "LB", dialCode: "+961", localLength: 8, allowedPrefixes: ["3", "7"], example: "71123456" },
  { country: "Turkey", iso2: "TR", dialCode: "+90", localLength: 10, allowedPrefixes: ["5"], example: "5012345678" },
  // USA/Canada and UK local numbering includes valid area ranges that are too broad for a compact safe prefix list.
  { country: "USA / Canada", iso2: "US", dialCode: "+1", localLength: 10, example: "4155550199" },
  { country: "United Kingdom", iso2: "GB", dialCode: "+44", localLength: 10, example: "7123456789" },
];

export const DEFAULT_COUNTRY_DIAL_CODE = "+962";

export function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

export function countryByDialCode(dialCode: string) {
  return COUNTRY_PHONE_RULES.find((country) => country.dialCode === dialCode) || COUNTRY_PHONE_RULES[0];
}

export function sanitizeLocalPhoneInput(rawValue: string, country: CountryPhoneRule) {
  let localNumber = digitsOnly(rawValue);
  const dialCodeDigits = digitsOnly(country.dialCode);
  const maxLocalLength = country.localLength || 15;

  if ((rawValue.includes("+") || localNumber.length > maxLocalLength) && localNumber.startsWith(dialCodeDigits)) {
    localNumber = localNumber.slice(dialCodeDigits.length);
  }

  return localNumber;
}

export function parsePhoneValue(value?: string | null): ParsedPhoneValue {
  const rawValue = String(value || "").trim();
  const defaultCountry = countryByDialCode(DEFAULT_COUNTRY_DIAL_CODE);

  if (!rawValue) {
    return { country: defaultCountry, localNumber: "" };
  }

  const rawDigits = digitsOnly(rawValue);
  if (rawValue.startsWith("+")) {
    const country = [...COUNTRY_PHONE_RULES]
      .sort((a, b) => digitsOnly(b.dialCode).length - digitsOnly(a.dialCode).length)
      .find((candidate) => rawDigits.startsWith(digitsOnly(candidate.dialCode)));

    if (country) {
      return {
        country,
        localNumber: rawDigits.slice(digitsOnly(country.dialCode).length),
      };
    }
  }

  return {
    country: defaultCountry,
    localNumber: sanitizeLocalPhoneInput(rawValue, defaultCountry),
  };
}

export function composePhoneValue(dialCode: string, localNumber: string) {
  return `${dialCode}${digitsOnly(localNumber)}`;
}

export function formatAllowedPrefixes(prefixes: string[]) {
  if (prefixes.length <= 1) {
    return prefixes[0] || "";
  }

  if (prefixes.length === 2) {
    return `${prefixes[0]} or ${prefixes[1]}`;
  }

  return `${prefixes.slice(0, -1).join(", ")}, or ${prefixes[prefixes.length - 1]}`;
}

export function phoneRequirementHint(country: CountryPhoneRule) {
  const lengthText = country.localLength
    ? `Enter exactly ${country.localLength} local digits`
    : "Enter 6 to 15 local digits";
  const prefixText = country.allowedPrefixes?.length
    ? ` starting with ${formatAllowedPrefixes(country.allowedPrefixes)}`
    : "";

  return `${lengthText}${prefixText}.`;
}

export function validatePhoneValue(value?: string | null, options: { required?: boolean } = {}): PhoneValidationResult {
  const parsed = parsePhoneValue(value);
  const localLength = parsed.localNumber.length;
  const composedValue = localLength ? composePhoneValue(parsed.country.dialCode, parsed.localNumber) : "";

  if (!localLength) {
    return {
      ...parsed,
      valid: !options.required,
      value: composedValue,
      message: options.required ? "Phone number is required." : "",
    };
  }

  if (parsed.country.localLength && localLength !== parsed.country.localLength) {
    return {
      ...parsed,
      valid: false,
      value: composedValue,
      message: `${parsed.country.country} phone number must be exactly ${parsed.country.localLength} digits. Enter the local number only.`,
    };
  }

  if (!parsed.country.localLength && (localLength < 6 || localLength > 15)) {
    return {
      ...parsed,
      valid: false,
      value: composedValue,
      message: "Phone number must be 6 to 15 digits. Enter the local number only.",
    };
  }

  if (
    parsed.country.allowedPrefixes?.length &&
    !parsed.country.allowedPrefixes.some((prefix) => parsed.localNumber.startsWith(prefix))
  ) {
    return {
      ...parsed,
      valid: false,
      value: composedValue,
      message: `Phone number must start with ${formatAllowedPrefixes(parsed.country.allowedPrefixes)} for ${parsed.country.country}.`,
    };
  }

  return {
    ...parsed,
    valid: true,
    value: composedValue,
    message: "",
  };
}
