/**
 * The product screens this site lays on its posters, captured by `marketing:site-stills` from the
 * studio's demo pages (`/demo/<screen>`), whole and at a phone's width. The capture script reads this
 * list too, so it imports nothing.
 *
 * @lintignore Knip's production run doesn't see the capture script that reads this.
 */
export const PIECES = {
  approve: "team-approve",
  billing: "team-billing",
  call: "team-call",
  callEnded: "team-call-ended",
  colleagueAnswers: "team-colleague-answers",
  colleaguePlays: "team-colleague-plays",
  courseDraft: "team-course-draft",
  courseStart: "team-course-start",
  courses: "team-courses",
  firstDay: "team-first-day",
  library: "team-library",
  newHire: "team-new-hire",
  ownAi: "team-own-ai",
  ownCourses: "team-own-courses",
  ownSituation: "team-own-situation",
  person: "team-person",
  required: "team-required",
  requiredBrazil: "team-required-brazil",
  requiredEurope: "team-required-europe",
  requiredKingdom: "team-required-kingdom",
  requiredStates: "team-required-states",
  salesCall: "team-sales-call",
  salesEnd: "team-sales-end",
  situation: "team-situation",
  whatTheySee: "team-what-they-see",
  zoonkCourses: "team-zoonk-courses",
  zoonkLesson: "team-zoonk-lesson",
} as const satisfies Record<string, string>;

export type PieceName = keyof typeof PIECES;

/**
 * The course pictures the pages use, copied to `/marketing/props/<name>.webp` by the same command.
 * @lintignore
 */
export const PROPS = [
  "creative-writing",
  "data-science",
  "digital-circuits",
  "economics",
  "graphic-design",
  "history",
  "laptop-chart",
  "law",
  "management",
  "psychology",
] as const;

export type PropName = (typeof PROPS)[number];
