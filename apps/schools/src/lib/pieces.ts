/**
 * The product screens this site lays on its posters, captured by `marketing:site-stills` from the
 * studio's demo pages (`/demo/<screen>`), whole and at a phone's width. The capture script reads this
 * list too, so it imports nothing.
 *
 * @lintignore Knip's production run doesn't see the capture script that reads this.
 */
export const PIECES = {
  absence: "school-absence",
  ai: "school-ai",
  ask: "school-ask",
  attendance: "school-attendance",
  cards: "school-cards",
  codeBr: "school-code-br",
  codeUs: "school-code-us",
  contract: "school-contract",
  diary: "school-diary",
  exams: "school-exams",
  family: "school-family",
  goal: "school-goal",
  lesson: "school-lesson",
  lessonHeard: "school-lesson-heard",
  lessonMap: "lesson-map",
  lessonRods: "lesson-rods",
  library: "school-library",
  list: "school-list",
  meeting: "school-meeting",
  paper: "school-paper",
  pictures: "school-pictures",
  plan: "school-plan",
  principal: "school-principal",
  report: "school-report",
  results: "school-results",
  rules: "school-rules",
  student: "school-student",
  talk: "school-talk",
  writing: "school-writing",
} as const satisfies Record<string, string>;

export type PieceName = keyof typeof PIECES;

/**
 * The poses the pages use, copied to `/marketing/cast/<name>.svg` by the same command.
 * @lintignore
 */
export const CAST = ["zu-cheer", "zu-proud", "zu-think", "zu-wow"] as const;

export type CastName = (typeof CAST)[number];
