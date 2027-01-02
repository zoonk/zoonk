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
  diary: "school-diary",
  duolingo: "school-duolingo",
  exams: "school-exams",
  family: "school-family",
  give: "school-give",
  goal: "school-goal",
  keys: "school-keys",
  language: "school-language",
  languageStudent: "school-language-student",
  lessonAverage: "lesson-average",
  lessonHeard: "school-lesson-heard",
  lessonWaves: "lesson-waves",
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
  rulesElsewhere: "school-rules-elsewhere",
  student: "school-student",
  talk: "school-talk",
  teacher: "school-teacher",
  town: "school-town",
} as const satisfies Record<string, string>;

export type PieceName = keyof typeof PIECES;

/**
 * The poses the pages use, copied to `/marketing/cast/<name>.svg` by the same command.
 * @lintignore
 */
export const CAST = ["zu-cheer", "zu-proud", "zu-think", "zu-wow"] as const;

export type CastName = (typeof CAST)[number];
