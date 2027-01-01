import { isDeepStrictEqual } from "node:util";
import { isJsonObject } from "@zoonk/utils/json";
import {
  type DrawnExplanation,
  drawnExplanationSchema,
} from "../../../library/drawings/drawn-contract";
import { wordsOfDrawn } from "../../../library/drawings/words-of-drawn";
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
  "ask",
  "press",
  "word",
  "line",
  "after",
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

/** Where a lesson's words go on its drawing: new in every version, made by us alone and nothing anybody reads. */
const ON_DRAWING: ReadonlySet<string> = new Set([
  "afterMarks",
  "drawing",
  "look",
  "marks",
  "part",
  "place",
  "places",
  "start",
]);

function dropPlaces(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((one) => dropPlaces(one));
  }

  return isJsonObject(value)
    ? Object.fromEntries(
        Object.entries(value)
          .filter(([key]) => !ON_DRAWING.has(key))
          .map(([key, one]) => [key, dropPlaces(one)]),
      )
    : value;
}

type DrawnAnswer = { line: string; word: string };

function toOption({ line, word, ...others }: DrawnAnswer, isCorrect: boolean) {
  return { ...others, isCorrect, reason: line, text: word };
}

/** What a try can end in is told as the options of a question are, with the right one marked. */
function withOptions(drawn: DrawnExplanation): object {
  if (drawn.kind !== "try") {
    return drawn;
  }

  const { misses, other, works, ...others } = drawn;
  const wrong = [...misses, ...(other ? [other] : [])];

  return {
    ...others,
    options: [toOption(works, true), ...wrong.map((answer) => toOption(answer, false))],
  };
}

/**
 * What a screen or a lesson's map says, where it's told on a drawing. `text` says the same words again for whatever reads
 * that alone, and goes only when it does. All the rest stays, so what no line can tell is still said to change.
 */
export function toRead(content: unknown): unknown {
  if (!isJsonObject(content)) {
    return content;
  }

  const { drawn, fields, ideas, ...rest } = content;
  const explanation = drawnExplanationSchema.safeParse(drawn);

  if (explanation.success) {
    const { text, ...others } = rest;
    const isSaid = text === wordsOfDrawn(explanation.data);

    return {
      ...others,
      ...(isSaid ? {} : { text }),
      drawn: dropPlaces(withOptions(explanation.data)),
    };
  }

  if (isJsonObject(fields) && "drawn" in fields) {
    return { ...content, fields: { ...fields, drawn: dropPlaces(fields.drawn) } };
  }

  return Array.isArray(ideas)
    ? {
        ...content,
        ideas: ideas.map((idea) =>
          isJsonObject(idea) && "cases" in idea ? { ...idea, cases: dropPlaces(idea.cases) } : idea,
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
  const isLabelAgain = key === "rule" && entry(after.parents.at(-1), "label") === after.value;
  const isActivity = key === "template" && entry(after.parents.at(-1), PARTS) !== undefined;

  return (
    isLabelAgain ||
    (isAdded &&
      !path.includes(PARTS) &&
      (STRUCTURE.has(key) || isActivity || path.includes(QUOTED_BASIS)))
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
