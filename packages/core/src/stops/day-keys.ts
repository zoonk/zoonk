import { z } from "zod";

const MISTAKES_KEY_PREFIX = "mistakes:";
const REVIEW_KEY_PREFIX = "review:";

function readKeyDate({ key, prefix }: { key: string; prefix: string }): string | null {
  return key.startsWith(prefix)
    ? (z.iso.date().safeParse(key.slice(prefix.length)).data ?? null)
    : null;
}

/** `date` is the learner-local ISO date the review is for. */
export function getReviewKey(date: string): string {
  return `${REVIEW_KEY_PREFIX}${date}`;
}

/** The learner-local ISO date a review's key was made for, or null for any other stop's key. */
export function readReviewKeyDate(key: string): string | null {
  return readKeyDate({ key, prefix: REVIEW_KEY_PREFIX });
}

/** `date` is the learner-local ISO date the mistakes are for. */
export function getMistakesKey(date: string): string {
  return `${MISTAKES_KEY_PREFIX}${date}`;
}

/** The learner-local ISO date a mistakes key was made for, or null for any other stop's key. */
export function readMistakesKeyDate(key: string): string | null {
  return readKeyDate({ key, prefix: MISTAKES_KEY_PREFIX });
}
