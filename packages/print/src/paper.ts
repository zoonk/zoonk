/** Millimeters. */
export const PAPERS = {
  a4: { height: 297, width: 210 },
  letter: { height: 279.4, width: 215.9 },
} as const;

export type Paper = keyof typeof PAPERS;

/** Office lasers leave about 5 mm at each edge unprinted, and a hole punch takes 12 mm at the left. */
export const PAGE_MARGIN = { bottom: 17, side: 15, top: 14 } as const;

/** Where a printer's tray holds Letter, from the paper sizes of Unicode's CLDR. Everywhere else it's A4. */
const LETTER_COUNTRIES = new Set("BZ CA CL CO CR GT MX NI PA PH PR SV US VE".split(" "));

/** `place` is ISO 3166, a country or a region of one. */
export function getPaper(place: string): Paper {
  const [country = place] = place.split("-");
  return LETTER_COUNTRIES.has(country) ? "letter" : "a4";
}
