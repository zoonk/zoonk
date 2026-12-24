import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";

const MOST_CHANGES = 3;
const MOST_LETTERS = 80;
/** What `seal` writes: its version, and three parts nobody can read. */
const SEALED = /^\d+\.[\w-]+\.[\w-]+\.[\w-]*$/u;

const fieldsSchema = z.record(z.string(), z.json()).nullable();

export type ShownChange = { after: string; before: string };

export function isSealed(value: string): boolean {
  return SEALED.test(value);
}

/** Only what reads by itself: a name, a mark, a word. Never an id, an address of a file or a sealed text. */
function toShown(value: unknown): string {
  if (typeof value === "number") {
    return String(value);
  }

  const word = typeof value === "string" ? value : "";
  const isForUs = [isUuid(word), isSealed(word), URL.canParse(word)].some(Boolean);
  return isForUs ? "" : word.slice(0, MOST_LETTERS);
}

/** What was there and what's there now, for each fact that changed and reads by itself. */
export function toShownChanges(before: unknown, after: unknown): ShownChange[] {
  const [old, next] = [fieldsSchema.parse(before), fieldsSchema.parse(after)];

  if (!old || !next) {
    return [];
  }

  return [...new Set([...Object.keys(old), ...Object.keys(next)])]
    .map((key) => ({ after: toShown(next[key]), before: toShown(old[key]) }))
    .filter((change) => change.after !== change.before)
    .slice(0, MOST_CHANGES);
}
