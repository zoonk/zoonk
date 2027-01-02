/**
 * The product screens this site lays on its posters, captured by `marketing:site-stills --site brands`
 * from the studio's demo pages (`/demo/<screen>`), whole and at a phone's width. The capture script
 * reads this list too, so it imports nothing.
 *
 * @lintignore Knip's production run doesn't see the capture script that reads this.
 */
export const PIECES = {
  askAI: "brand-ask-ai",
  bikes: "brand-bikes",
  booking: "brand-booking",
  course: "brand-course",
  courseNext: "brand-course-next",
  docsCourse: "brand-docs-course",
  docsStep: "brand-docs-step",
  draft: "brand-draft",
  film: "brand-film",
  freshBag: "brand-fresh-bag",
  helpPage: "brand-help-page",
  job: "brand-job",
  jobPlan: "brand-job-plan",
  maker: "brand-maker",
  newSpot: "brand-new-spot",
  numbers: "brand-numbers",
  products: "brand-products",
  published: "brand-published",
  questions: "brand-questions",
  reminders: "brand-reminders",
  roastery: "brand-roastery",
  robots: "brand-robots",
  saveSpot: "brand-save-spot",
  shopPage: "brand-shop-page",
  sourCup: "brand-sour-cup",
  team: "brand-team",
  waysToCoffee: "brand-ways-to-coffee",
} as const satisfies Record<string, string>;

/**
 * The ones that end with their last line instead of the phone's height, since some languages take more.
 * @lintignore
 */
export const ENDS_WITH_ITS_WORDS: ReadonlySet<string> = new Set([
  "askAI",
  "courseNext",
  "job",
  "products",
  "published",
  "team",
]);

export type PieceName = keyof typeof PIECES;

/**
 * The poses the pages use, copied to `/marketing/cast/<name>.svg` by the same command.
 * @lintignore
 */
export const CAST = ["zu-cheer", "zu-think"] as const;

export type CastName = (typeof CAST)[number];
