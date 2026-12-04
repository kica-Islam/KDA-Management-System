import { getCountries } from "libphonenumber-js";

let cache: string[] | null = null;

/** Country names in English, sorted, for "Country of origin". */
export function countryNames(): string[] {
  if (cache) return cache;
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  cache = Array.from(new Set(getCountries().map((code) => names.of(code) ?? code))).sort((a, b) =>
    a.localeCompare(b),
  );
  return cache;
}
