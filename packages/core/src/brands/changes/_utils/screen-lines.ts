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

/** How a new screen is put together, which its words and place already tell. */
const STRUCTURE: ReadonlySet<string> = new Set(["id", "kind", "position", "variant"]);

/** A sentence of an earlier screen, read there, that a wrong answer brings back. */
const QUOTED_BASIS = "basis";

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

/** How to draw a screen's picture, which nobody on the lesson reads. */
function isDrawingRequest(path: readonly string[]): boolean {
  const [field, parent] = path.toReversed();
  return parent === "image" && field === "prompt";
}

type Leaf = {
  after: unknown;
  before: unknown;
  parents: { after: unknown; before: unknown };
  path: readonly string[];
};

function toLeaves({ after, before, parents, path }: Leaf): Leaf[] {
  const keys = [...new Set([...keysOf(before), ...keysOf(after)])];

  if (keys.length === 0) {
    return [{ after, before, parents, path }];
  }

  const isList = Array.isArray(before) || Array.isArray(after);
  const ordered = isList ? keys : keys.toSorted((left, right) => rankOf(left) - rankOf(right));

  const read = ordered.filter((key) => !isDrawingRequest([...path, key]));

  return read.flatMap((key) =>
    toLeaves({
      after: entry(after, key),
      before: entry(before, key),
      parents: { after, before },
      path: [...path, key],
    }),
  );
}

function toLine({ after, before, parents, path }: Leaf): ReviewLine | null {
  const [was, is] = [textOf(before), textOf(after)];
  const key = path.findLast((part) => !/^\d+$/u.test(part)) ?? "";

  const isAdded = parents.before === undefined || parents.before === null;
  const isHidden = key === "id" || (isAdded && (STRUCTURE.has(key) || path.includes(QUOTED_BASIS)));

  if ((was === null && is === null) || isHidden || (!READ_KEYS.has(key) && was === is)) {
    return null;
  }

  const role = roleOf(path);

  return {
    after: is,
    before: was,
    correct: role === "answer" ? correctness(parents.before, parents.after) : null,
    role,
  };
}

const KEYED_TEXT: Partial<Record<string, string>> = { isCorrect: "text", isTrue: "statement" };

/** A changed value no line tells: anything but text, except a right answer beside its own words. */
function isUnseen(leaf: Leaf, isAdded: boolean): boolean {
  const key = leaf.path.findLast((part) => !/^\d+$/u.test(part)) ?? "";
  const isStructure = isAdded && (STRUCTURE.has(key) || leaf.path.includes(QUOTED_BASIS));

  if (isStructure || isDeepStrictEqual(leaf.before ?? null, leaf.after ?? null) || toLine(leaf)) {
    return false;
  }

  const words = KEYED_TEXT[leaf.path.at(-1) ?? ""];

  return !(
    words &&
    [leaf.parents.after, leaf.parents.before].some((side) => typeof entry(side, words) === "string")
  );
}

/**
 * Every line of a screen or a question in reading order, changed or not, so a change is read where
 * it sits, and whether something changes that no line tells, such as how an activity works.
 */
export function readScreen({ after, before }: { after: unknown; before: unknown }): {
  hasUnseen: boolean;
  lines: ReviewLine[];
} {
  const leaves = toLeaves({ after, before, parents: { after, before }, path: [] });

  return {
    // What a removed screen held no longer matters.
    hasUnseen: after !== null && leaves.some((leaf) => isUnseen(leaf, before === null)),
    lines: leaves.flatMap((leaf) => toLine(leaf) ?? []),
  };
}

export function changesLine({ after, before, correct }: ReviewLine): boolean {
  return after !== before || (correct !== null && correct.after !== correct.before);
}

/** One text of a screen, where its content keeps it. */
export type ScreenText = {
  correct: boolean | null;
  /** The keys that lead to it, a list's places included. */
  path: string[];
  role: ReviewLine["role"];
  text: string;
};

/** Everything someone reads on a screen, in reading order. */
export function readScreenTexts(content: unknown): ScreenText[] {
  const leaves = toLeaves({
    after: content,
    before: content,
    parents: { after: content, before: content },
    path: [],
  });

  return leaves.flatMap((leaf) => {
    const line = toLine(leaf);

    return line && typeof leaf.after === "string" && leaf.after.trim() !== ""
      ? [
          {
            correct: line.correct?.after ?? null,
            path: [...leaf.path],
            role: line.role,
            text: leaf.after,
          },
        ]
      : [];
  });
}
