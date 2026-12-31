import { type DrawnDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { listBookWords } from "@zoonk/core/library/drawings/drawing-words";
import { type DrawnLine } from "@zoonk/core/library/drawings/drawn-lines";
import { findNumbersLeft } from "@zoonk/core/library/drawings/numbers-on-picture";
import { z } from "zod";

const editSchema = z.object({ text: z.string(), was: z.string() });

/** What somebody changed and hasn't published, each with what it said when they did. */
export const drawnDraftSchema = z.object({
  dropped: z.array(z.string()),
  onPicture: z.record(z.string(), z.string()),
  said: z.record(z.string(), editSchema),
});

export type DrawnDraft = z.infer<typeof drawnDraftSchema>;

export const NO_DRAFT: DrawnDraft = { dropped: [], onPicture: {}, said: {} };

export function listAllLines({ map, screens }: DrawnDetail): DrawnLine[] {
  return [...screens.flatMap(({ lines }) => lines), ...map];
}

function without<Value>(record: Readonly<Record<string, Value>>, key: string) {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
}

/** Typed back to what it says live, it's no change. */
export function sayLine(draft: DrawnDraft, line: DrawnLine, text: string): DrawnDraft {
  const said = without(draft.said, line.at);
  const { was = line.text } = draft.said[line.at] ?? {};
  return { ...draft, said: text === line.text ? said : { ...said, [line.at]: { text, was } } };
}

export function sayOnPicture(draft: DrawnDraft, now: string, text: string): DrawnDraft {
  const onPicture = without(draft.onPicture, now);
  const said = text.trim();

  return {
    ...draft,
    onPicture: said === "" || said === now ? onPicture : { ...onPicture, [now]: said },
  };
}

export function toggleDropped(draft: DrawnDraft, drop: string): DrawnDraft {
  const { dropped } = draft;

  return {
    ...draft,
    dropped: dropped.includes(drop) ? dropped.filter((one) => one !== drop) : [...dropped, drop],
  };
}

/** Of the draft, what still has a place in the lesson as it is now. */
export function readDraft(draft: DrawnDraft, detail: DrawnDetail): DrawnDraft {
  const lines = new Map(listAllLines(detail).map((line) => [line.at, line.text]));
  const words = new Set(listBookWords(detail.drawing));
  const drops = new Set(detail.screens.flatMap(({ drop }) => drop ?? []));

  return {
    dropped: draft.dropped.filter((drop) => drops.has(drop)),
    onPicture: Object.fromEntries(
      Object.entries(draft.onPicture).filter(([now]) => words.has(now)),
    ),
    said: Object.fromEntries(
      Object.entries(draft.said).filter(
        ([at, { text }]) => lines.has(at) && lines.get(at) !== text,
      ),
    ),
  };
}

export function isDraftEmpty({ dropped, onPicture, said }: DrawnDraft): boolean {
  return dropped.length + Object.keys(onPicture).length + Object.keys(said).length === 0;
}

export function toEdits({ dropped, onPicture, said }: DrawnDraft) {
  return {
    dropped,
    onPicture,
    said: Object.fromEntries(Object.entries(said).map(([at, { text }]) => [at, text])),
  };
}

/** What keeps it from going live, by where it is: a line left empty, or a number its picture still shows. */
export type DrawnProblem = { kind: "empty" } | { kind: "number"; number: string };

export function findProblems(draft: DrawnDraft, detail: DrawnDetail): Map<string, DrawnProblem> {
  const edits = toEdits(draft);

  const empty = Object.entries(edits.said).flatMap(([at, text]) =>
    text.trim() === "" ? [[at, { kind: "empty" }] as const] : [],
  );

  const left = findNumbersLeft({
    before: new Map(listAllLines(detail).map(({ at, text }) => [at, text])),
    edits,
    shown: listBookWords(detail.drawing),
  });

  return new Map<string, DrawnProblem>([
    ...left.map(({ at, number }) => [at, { kind: "number", number }] as const),
    ...empty,
  ]);
}
