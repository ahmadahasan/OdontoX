import { useId } from "react";
import {
  COUNTRY_PHONE_RULES,
  countryByDialCode,
  parsePhoneValue,
  phoneRequirementHint,
  sanitizeLocalPhoneInput,
  validatePhoneValue,
} from "../lib/countryCodes";

type CountryPhoneInputProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  tone?: "dark" | "light";
};

export function CountryPhoneInput({
  label,
  value,
  onChange,
  required = false,
  disabled = false,
  className = "",
  tone = "dark",
}: CountryPhoneInputProps) {
  const inputId = useId();
  const parsed = parsePhoneValue(value);
  const validation = validatePhoneValue(value, { required });
  const shouldShowError = Boolean(validation.message && (required || parsed.localNumber));
  const isLight = tone === "light";
  const labelClass = isLight ? "text-xs text-slate-600" : "text-[14px] font-semibold text-white";
  const controlClass = isLight
    ? "border-slate-300 bg-transparent text-slate-900 placeholder:text-slate-500"
    : "border-white/45 bg-transparent text-white placeholder:text-white/45";
  const errorClass = isLight ? "text-rose-700" : "text-red-200";

  return (
    <div className={className}>
      <label htmlFor={inputId} className={labelClass}>
        {label}
      </label>
      <div className="mt-1 grid grid-cols-[minmax(116px,150px)_1fr] gap-2 max-sm:grid-cols-1">
        <select
          value={parsed.country.dialCode}
          onChange={(event) => {
            const country = countryByDialCode(event.target.value);
            onChange(`${country.dialCode}${parsed.localNumber}`);
          }}
          disabled={disabled}
          aria-label={`${label} country code`}
          className={`block w-full border-0 border-b rounded-none px-0 py-2 text-sm outline-none disabled:opacity-60 ${controlClass}`}
        >
          {COUNTRY_PHONE_RULES.map((country) => (
            <option key={country.iso2} value={country.dialCode}>
              {country.country} {country.dialCode}
            </option>
          ))}
        </select>
        <input
          id={inputId}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={parsed.localNumber}
          onChange={(event) => {
            const localNumber = sanitizeLocalPhoneInput(event.target.value, parsed.country);
            onChange(`${parsed.country.dialCode}${localNumber}`);
          }}
          disabled={disabled}
          required={required}
          placeholder={`Local number, e.g. ${parsed.country.example}`}
          className={`block w-full border-0 border-b rounded-none px-0 py-2 text-sm outline-none disabled:opacity-60 ${controlClass}`}
        />
      </div>
      <p className={`mt-1 min-h-4 text-xs ${shouldShowError ? errorClass : isLight ? "text-slate-500" : "text-white/55"}`}>
        {shouldShowError ? validation.message : phoneRequirementHint(parsed.country)}
      </p>
    </div>
  );
}
