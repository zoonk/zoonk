/** Millimeters. */
export const PAPERS = {
  a4: { height: 297, width: 210 },
  letter: { height: 279.4, width: 215.9 },
} as const;

export type Paper = keyof typeof PAPERS;

/** Office lasers leave about 5 mm at each edge unprinted, and a hole punch takes 12 mm at the left. */
export const PAGE_MARGIN = { bottom: 17, side: 15, top: 14 } as const;
