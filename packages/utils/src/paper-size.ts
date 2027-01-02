/** Where a printer's tray holds Letter, from the paper sizes of Unicode's CLDR. Everywhere else it's A4. */
const LETTER_COUNTRIES = new Set("BZ CA CL CO CR GT MX NI PA PH PR SV US VE".split(" "));

/** `place` is ISO 3166, a country or a region of one. */
export function getPaper(place: string): "a4" | "letter" {
  const [country = place] = place.split("-");
  return LETTER_COUNTRIES.has(country) ? "letter" : "a4";
}
