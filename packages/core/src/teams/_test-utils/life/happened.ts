import { type Step } from "./make-life";

/** What a step can come to, beside changing something: the moments that a kind of step alone doesn't show. */
export const MOMENTS = [
  "a call came after its plan ended",
  "a call came once its lesson was settled",
  "a lesson cost all it may",
  "its limit had no room",
  "news of a month came and its bill didn't",
  "our own ceiling had no room",
  "the clocks changed that day",
  "two entries became one",
  "two things ended at one moment",
  "what failed three times waits for tomorrow",
] as const;

type Happened = (typeof MOMENTS)[number] | Step["what"];

/** How often each did, since a life in which nothing happens is always as promised. */
export const happened = new Map<Happened, number>();

export const addOne = (what: Happened): unknown =>
  happened.set(what, (happened.get(what) ?? 0) + 1);
