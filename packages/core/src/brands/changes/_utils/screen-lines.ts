import { isDeepStrictEqual } from "node:util";
import { isJsonObject } from "@zoonk/utils/json";
import { drawnExplanationSchema } from "../../../library/drawings/drawn-contract";
import { linesOfDrawn } from "../../../library/drawings/words-of-drawn";
import {
  type Place,
  entry,
  isRight,
  isSearched,
  isToldByMark,
  isToldElsewhere,
  keyOf,
  sayValue,
} from "./screen-answers";

/** Text someone reads on a screen, before and after. A side that lacks it is null. */
export type ReviewLine = {
  after: string | null;
  before: string | null;
  /** Whether picking it was right, and is; null when nobody picks it. */
  correct: { after: boolean; before: boolean } | null;
  /** `step` is one of those a learner finds the mistake in, so the right one to pick is the wrong step. */
  role: "answer" | "step" | "text" | "title";
};

/** The order a person meets a screen's words in; stored content keeps none. */
const READING_ORDER = [
  "title",
  "label",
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
  "groups",
  "items",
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
const STRUCTURE: ReadonlySet<string> = new Set(["kind", "position", "variant"]);

/** An activity's own parts, where how it's put together decides what counts as right. */
const PARTS = "fields";

/** A sentence of an earlier screen, read there, that a wrong answer brings back. */
const QUOTED_BASIS = "basis";

const READ_KEYS: ReadonlySet<string> = new Set(READING_ORDER);

function rankOf(key: string): number {
  const rank = READING_ORDER.indexOf(key);
  return rank === -1 ? READING_ORDER.length : rank;
}

function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((_, index) => String(index));
  }

  return isJsonObject(value) ? Object.keys(value) : [];
}

function roleOf(leaf: Leaf): ReviewLine["role"] {
  const { path } = leaf;
  const key = path.at(-1) ?? "";

  if (key === "title") {
    return "title";
  }

  if (isSearched(leaf.after) || isSearched(leaf.before)) {
    return "step";
  }

  return correctness(leaf) !== null || (key === "text" && path.includes("options"))
    ? "answer"
    : "text";
}

function correctness({ after, before }: Leaf): ReviewLine["correct"] {
  const [was, is] = [isRight(before), isRight(after)];
  return was === null && is === null ? null : { after: is === true, before: was === true };
}

/** How to draw a screen's picture, which nobody on the lesson reads. */
function isDrawingRequest(path: readonly string[]): boolean {
  const [field, parent] = path.toReversed();
  return parent === "image" && field === "prompt";
}

type Sides<Value> = { after: Value; before: Value };

function readRequest(content: unknown): string | null {
  const image = entry(content, "image");
  const request = entry(image, "prompt");
  return typeof request === "string" && request !== entry(image, "alt") ? request : null;
}

/** How a picture is asked for, once that changes and its description doesn't say it. */
function readDrawing({ after, before }: Sides<unknown>): Sides<string | null> | null {
  const drawing = { after: readRequest(after), before: readRequest(before) };
  return drawing.after === null || drawing.after === drawing.before ? null : drawing;
}

type Side = Omit<Place, "path">;
type Leaf = { after: Place; before: Place; path: readonly string[] };

function isRow(value: unknown, isInList: boolean): boolean {
  return (
    isInList &&
    Array.isArray(value) &&
    value.every((cell) => cell === null || typeof cell !== "object")
  );
}

function toLeaves({
  path,
  after,
  before,
}: {
  after: Side;
  before: Side;
  path: readonly string[];
}): Leaf[] {
  const isInList = [before, after].some(({ parents }) => Array.isArray(parents.at(-1)));
  const isWhole = [before, after].some(({ value }) => isRow(value, isInList));

  const keys = isWhole
    ? []
    : [...new Set([...keysOf(before.value), ...keysOf(after.value)])].filter((key) =>
        [before, after].some(({ value }) => entry(value, key) !== undefined),
      );

  if (keys.length === 0) {
    return [{ after: { ...after, path }, before: { ...before, path }, path }];
  }

  const isList = Array.isArray(before.value) || Array.isArray(after.value);
  const ordered = isList ? keys : keys.toSorted((left, right) => rankOf(left) - rankOf(right));
  const read = ordered.filter((key) => !isDrawingRequest([...path, key]));

  const into = ({ parents, value }: Side, key: string): Side => ({
    parents: [...parents, value],
    value: entry(value, key),
  });

  return read.flatMap((key) =>
    toLeaves({ after: into(after, key), before: into(before, key), path: [...path, key] }),
  );
}

/** A case on the lesson's map, without which part of the drawing its small copy shows. */
function toReadCase(one: unknown): unknown {
  if (!isJsonObject(one)) {
    return one;
  }

  const { part: _part, place: _place, ...said } = one;
  return said;
}

/**
 * What a screen or a lesson's map says. One on a drawing says its words twice, and the rest of it is where on the drawing
 * they go: that's new in every version, and tells nobody anything.
 */
export function toRead(content: unknown): unknown {
  if (!isJsonObject(content)) {
    return content;
  }

  const { fields, ideas, title } = content;
  const drawn = drawnExplanationSchema.safeParse(content.drawn);

  if (drawn.success) {
    return { items: linesOfDrawn(drawn.data), title };
  }

  if (isJsonObject(fields) && isJsonObject(fields.drawn)) {
    return { ...content, fields: { ...fields, drawn: { asks: fields.drawn.asks } } };
  }

  return Array.isArray(ideas)
    ? {
        ...content,
        ideas: ideas.map((idea) =>
          isJsonObject(idea) && Array.isArray(idea.cases)
            ? { ...idea, cases: idea.cases.map((one) => toReadCase(one)) }
            : idea,
        ),
      }
    : content;
}

function listLeaves({ after, before }: Sides<unknown>): Leaf[] {
  return toLeaves({
    after: { parents: [], value: toRead(after) },
    before: { parents: [], value: toRead(before) },
    path: [],
  });
}

/** What a new screen holds for the app alone, which its words and place already tell. */
function isStructure({ after, before, path }: Leaf): boolean {
  const isAdded = (before.parents.at(-1) ?? null) === null;
  const key = keyOf(path);
  const isActivity = key === "template" && entry(after.parents.at(-1), PARTS) !== undefined;

  return (
    isAdded &&
    !path.includes(PARTS) &&
    (STRUCTURE.has(key) || isActivity || path.includes(QUOTED_BASIS))
  );
}

function toLine(leaf: Leaf): ReviewLine | null {
  const { after, before, path } = leaf;
  const [was, is] = [sayValue(before), sayValue(after)];
  const key = keyOf(path);
  const correct = correctness(leaf);

  if (
    (was === null && is === null) ||
    key === "id" ||
    isStructure(leaf) ||
    (!READ_KEYS.has(key) && correct === null && was === is)
  ) {
    return null;
  }

  return { after: is, before: was, correct, role: roleOf(leaf) };
}

/** A changed value no line tells: anything but text, except what another line says with it. */
function isUnseen(leaf: Leaf): boolean {
  const { after, before } = leaf;

  if (
    keyOf(leaf.path) === "id" ||
    isStructure(leaf) ||
    isDeepStrictEqual(before.value ?? null, after.value ?? null) ||
    toLine(leaf)
  ) {
    return false;
  }

  return ![after, before].some((side) => isToldByMark(side) || isToldElsewhere(side));
}

/**
 * Every line of a screen or a question in reading order, changed or not, so a change is read where
 * it sits, how its picture is asked for, and whether something changes that none of it tells, such
 * as how an activity works.
 */
export function readScreen({ after, before }: Sides<unknown>): {
  drawing: Sides<string | null> | null;
  hasUnseen: boolean;
  lines: ReviewLine[];
} {
  const leaves = listLeaves({ after, before });

  return {
    drawing: readDrawing({ after, before }),
    // What a removed screen held no longer matters.
    hasUnseen: after !== null && leaves.some((leaf) => isUnseen(leaf)),
    lines: leaves.flatMap((leaf) => toLine(leaf) ?? []),
  };
}

export function changesLine({ after, before, correct }: ReviewLine): boolean {
  return after !== before || (correct !== null && correct.after !== correct.before);
}

/** Everything someone reads on a screen, in reading order. */
export function readScreenTexts(content: unknown): string[] {
  return listLeaves({ after: content, before: content }).flatMap((leaf) => {
    const { value } = leaf.after;
    return typeof value === "string" && value.trim() !== "" && toLine(leaf) ? [value] : [];
  });
}
