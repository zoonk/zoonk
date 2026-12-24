import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";

const MOST_CHANGES = 3;
const MOST_LETTERS = 80;
/** What `seal` writes: its version, and three parts nobody can read. */
const SEALED = /^\d+\.[\w-]+\.[\w-]+\.[\w-]*$/u;

/** Our own word for a state, such as "closed" or "toCheck", which is in no reader's language. */
const OUR_WORD = /^[a-z]+(?:[A-Z][a-z]*)*$/u;

type Fields = Record<string, z.infer<ReturnType<typeof z.json>>>;

const fieldsSchema = z.record(z.string(), z.json()).nullable();

export type ShownChange = {
  /** A number stays one, for the page to write as its reader does. */
  after: number | string;
  before: number | string;
  /** True for a job at the school, which the page says in the reader's words when it's one of ours. */
  isRole: boolean;
};

export function isSealed(value: string): boolean {
  return SEALED.test(value);
}

/** Only what reads by itself: a name, a mark, a word. Never an id, an address of a file or a sealed text. */
function toShown(value: unknown): number | string {
  if (typeof value === "number") {
    return value;
  }

  const word = typeof value === "string" ? value : "";

  const isForUs = [isUuid(word), isSealed(word), OUR_WORD.test(word), URL.canParse(word)].some(
    Boolean,
  );

  return isForUs ? "" : word.slice(0, MOST_LETTERS);
}

/** A role's own key stays, and a count that was only kept on one side says nothing alone. */
function toShownFact({
  key,
  one,
  other,
}: {
  key: string;
  one: Fields;
  other: Fields;
}): number | string {
  const value = one[key];

  if (key === "role" && typeof value === "string" && !isUuid(value)) {
    return value;
  }

  return typeof value === "number" && !(key in other) ? "" : toShown(value);
}

/** What was there and what's there now, for each fact that changed and reads by itself. */
export function toShownChanges(before: unknown, after: unknown): ShownChange[] {
  const [old, next] = [fieldsSchema.parse(before), fieldsSchema.parse(after)];

  if (!old || !next) {
    return [];
  }

  return [...new Set([...Object.keys(old), ...Object.keys(next)])]
    .map((key) => ({
      after: toShownFact({ key, one: next, other: old }),
      before: toShownFact({ key, one: old, other: next }),
      isRole: key === "role",
    }))
    .filter((change) => change.after !== change.before)
    .slice(0, MOST_CHANGES);
}
