/**
 * The product screens this site lays on its posters, captured by `marketing:site-stills --site brands`
 * from the studio's demo pages (`/demo/<screen>`), whole and at a phone's width. The capture script
 * reads this list too, so it imports nothing.
 *
 * @lintignore Knip's production run doesn't see the capture script that reads this.
 */
export const PIECES = {
  bikes: "brand-bikes",
  booking: "brand-booking",
  docs: "brand-docs",
  job: "brand-job",
  jobPlan: "brand-job-plan",
  newCourse: "brand-new-course",
  people: "brand-people",
  problems: "brand-problems",
  products: "brand-products",
  roastery: "brand-roastery",
  robots: "brand-robots",
  team: "brand-team",
  understood: "brand-understood",
} as const satisfies Record<string, string>;

/**
 * The ones that end with their last line instead of the phone's height, since some languages take more.
 * @lintignore
 */
export const ENDS_WITH_ITS_WORDS: ReadonlySet<string> = new Set(["job", "products", "team"]);

export type PieceName = keyof typeof PIECES;

/**
 * The poses the pages use, copied to `/marketing/cast/<name>.svg` by the same command.
 * @lintignore
 */
export const CAST = ["zu-cheer", "zu-think"] as const;

export type CastName = (typeof CAST)[number];
