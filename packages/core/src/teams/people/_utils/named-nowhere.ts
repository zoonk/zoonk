import { type Filter } from "@zoonk/db";

/**
 * Nothing of the company's says it was them: a link they made, a course they gave or keep right, a document's rule they
 * settled. Only then can an entry go. Any other stays, as somebody who left.
 */
export const NAMED_NOWHERE = {
  alsoAnswersFor: false,
  answersFor: false,
  buddyOf: false,
  checks: false,
  confirmed: false,
  gave: false,
  keeps: false,
  linksMade: false,
  notesToAnswer: false,
  settledPoints: false,
} satisfies Filter<"teamsPeople">;
