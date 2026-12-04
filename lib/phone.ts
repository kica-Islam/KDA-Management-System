import {
  type CountryCode,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";

export const DEFAULT_PHONE_COUNTRY: CountryCode = "KR";

/** Countries first by name, with their dialling codes, for the phone picker. */
export function phoneCountries(): { code: CountryCode; label: string }[] {
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  return getCountries()
    .map((code) => ({ code, name: names.of(code) ?? code, dial: getCountryCallingCode(code) }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ code, name, dial }) => ({ code, label: `+${dial} ${name}` }));
}

export function isCountryCode(value: string): value is CountryCode {
  return (getCountries() as string[]).includes(value);
}

/** The number in E.164 (+821012345678), or null when it is not a valid number. */
export function toE164(number: string, country: string): string | null {
  const trimmed = number.trim();
  if (!trimmed) return null;
  const parsed = parsePhoneNumberFromString(trimmed, isCountryCode(country) ? country : DEFAULT_PHONE_COUNTRY);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

/** E.164 → the country and national number, to prefill the phone picker. */
export function splitPhone(e164: string | null | undefined): { country: string; number: string } {
  if (!e164) return { country: DEFAULT_PHONE_COUNTRY, number: "" };
  const parsed = parsePhoneNumberFromString(e164);
  if (!parsed) return { country: DEFAULT_PHONE_COUNTRY, number: e164 };
  return { country: parsed.country ?? DEFAULT_PHONE_COUNTRY, number: parsed.formatNational() };
}

/** +82 10-1234-5678 style, for display. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return "—";
  const parsed = parsePhoneNumberFromString(e164);
  return parsed ? parsed.formatInternational() : e164;
}

/** wa.me link digits. */
export function whatsappDigits(e164: string | null | undefined): string | null {
  if (!e164) return null;
  const digits = e164.replace(/\D/g, "");
  return digits.length >= 6 ? digits : null;
}
