/**
 * Everything a company can see about one person. What it's shown is built from these fields alone, and
 * the pages that promise it (the public one, the person's own, the notice) draw this list, so
 * neither can say less than the other.
 *
 * - `email`: the one they log in with.
 * - `given`: what it gave, the day the person started and the day they finished.
 * - `excused`: why somebody was excused from a course, which an inspector may read too.
 * - `face`: the photo of the account they log in with, or the face they picked instead.
 * - `askedByLaw`: what only the company can say of them and a law asks, such as being under 18.
 * - `tests`: "passed" or "not yet", on what it called a test.
 * - `minutes`: the course's paid minutes, the same for everyone who finishes.
 * - `proof`: signatures and certificates it asked for.
 * - `teamLevel`: how five people or more are doing, never who.
 * - `sent`: a question the person sent, or a practice they picked to show.
 */
export const COMPANY_SEES = [
  "email",
  "face",
  "given",
  "excused",
  "askedByLaw",
  "tests",
  "minutes",
  "proof",
  "teamLevel",
  "sent",
] as const;

export type CompanySees = (typeof COMPANY_SEES)[number];

/** What no page, file, message, bill or answer of a company ever has. */
export const ONLY_PERSON_SEES = ["answers", "practice", "ownLearning", "questions"] as const;

export type OnlyPersonSees = (typeof ONLY_PERSON_SEES)[number];
