import { isDeepStrictEqual } from "node:util";
import { isJsonObject } from "@zoonk/utils/json";

/** Text someone reads on a screen, before and after. A side that lacks it is null. */
export type ReviewLine = {
  after: string | null;
  before: string | null;
  /** Whether it counted, and counts, as a right answer; null when it isn't an answer. */
  correct: { after: boolean; before: boolean } | null;
  role: "answer" | "text" | "title";
};

/** The order a person meets a screen's words in; stored content keeps none. */
const READING_ORDER = [
  "title",
  "symbol",
  "context",
  "mission",
  "problem",
  "statement",
  "question",
  "prompt",
  "template",
  "text",
  "ideas",
  "steps",
  "result",
  "options",
  "answers",
  "acceptedAnswers",
  "reveal",
  "feedback",
  "reason",
  "explanation",
  "sampleAnswer",
  "keyPoints",
  "distractors",
];

const READ_KEYS: ReadonlySet<string> = new Set(READING_ORDER);
const ANSWER_LISTS: ReadonlySet<string> = new Set(["acceptedAnswers", "answers"]);

function rankOf(key: string): number {
  const rank = READING_ORDER.indexOf(key);
  return rank === -1 ? READING_ORDER.length : rank;
}

function entry(value: unknown, key: string): unknown {
  if (Array.isArray(value)) {
    return value[Number(key)];
  }

  return isJsonObject(value) ? value[key] : undefined;
}

function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((_, index) => String(index));
  }

  return isJsonObject(value) ? Object.keys(value) : [];
}

function textOf(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }

  return typeof value === "number" ? String(value) : null;
}

function correctness(before: unknown, after: unknown): ReviewLine["correct"] {
  const key = [before, after].some((side) => entry(side, "isTrue") !== undefined)
    ? "isTrue"
    : "isCorrect";

  const [was, is] = [entry(before, key), entry(after, key)];

  return typeof was === "boolean" || typeof is === "boolean"
    ? { after: is === true, before: was === true }
    : null;
}

function roleOf(path: readonly string[]): ReviewLine["role"] {
  const key = path.at(-1) ?? "";

  if (key === "title") {
    return "title";
  }

  return key === "statement" ||
    path.some((part) => ANSWER_LISTS.has(part)) ||
    (key === "text" && path.includes("options"))
    ? "answer"
    : "text";
}

/**
 * Every line of a screen or a question in reading order, changed or not, so a change is read where
 * it sits. A value a person doesn't read, such as an id, shows only when it's text that changed.
 */
export function toReviewLines({
  after,
  before,
  parents = { after, before },
  path = [],
}: {
  after: unknown;
  before: unknown;
  parents?: { after: unknown; before: unknown };
  path?: readonly string[];
}): ReviewLine[] {
  const keys = [...new Set([...keysOf(before), ...keysOf(after)])];

  if (keys.length > 0) {
    const isList = Array.isArray(before) || Array.isArray(after);
    const ordered = isList ? keys : keys.toSorted((left, right) => rankOf(left) - rankOf(right));

    return ordered.flatMap((key) =>
      toReviewLines({
        after: entry(after, key),
        before: entry(before, key),
        parents: { after, before },
        path: [...path, key],
      }),
    );
  }

  const [was, is] = [textOf(before), textOf(after)];
  const key = path.findLast((part) => !/^\d+$/u.test(part)) ?? "";
  const isRead = READ_KEYS.has(key);

  if ((was === null && is === null) || (!isRead && (key === "id" || isDeepStrictEqual(was, is)))) {
    return [];
  }

  const role = roleOf(path);

  return [
    {
      after: is,
      before: was,
      correct: role === "answer" ? correctness(parents.before, parents.after) : null,
      role,
    },
  ];
}

export function changesLine({ after, before, correct }: ReviewLine): boolean {
  return after !== before || (correct !== null && correct.after !== correct.before);
}
