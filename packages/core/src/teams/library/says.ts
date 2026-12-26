import { type LawCard } from "../../requirements/requirement-contract";

/** `alone` says it when nothing else was typed, and only surely enough for a list somebody picks from. */
export type SubjectPhrases = readonly (readonly [
  subject: LawCard["subject"],
  said: readonly RegExp[],
  alone?: RegExp,
])[];

/** Brazil's rule on how work fits people. Lifting, call centers and checkouts are all in it, so it never picks one by itself. */
export const NR_17 = "nr[- ]?17";

/** Any of these phrases, as whole words. They're written as `toPlainWords` leaves them. */
export function says(...phrases: readonly string[]): RegExp {
  return new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${phrases.join("|")})(?![\p{L}\p{N}])`, "u");
}

/** Both, whichever comes first: "hygiene in a bakery" and "a bakery's hygiene". */
export function saysBoth(one: readonly string[], other: readonly string[]): RegExp {
  const [first, second] = [says(...one).source, says(...other).source];
  return new RegExp(`^(?=.*${first})(?=.*${second})`, "u");
}

/** Nothing else was typed. Alone these words say what it's about, and beside others they may not. */
export function saysOnly(...phrases: readonly string[]): RegExp {
  return new RegExp(`^(?:${phrases.join("|")})$`, "u");
}
