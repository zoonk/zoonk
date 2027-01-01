import { countToWrite } from "../count-to-write";
import { type Point } from "../place-link";
import { type SeenTraining } from "../seen-training";
import { waitsForCheck } from "../waits-for-check";
import { type Changes } from "./settle-update";

export type ToSettle =
  | { id: "failed"; kind: "failed"; lessons: number | undefined }
  | { id: "stillRight"; kind: "stillRight" }
  | { id: "unchecked"; kind: "unchecked" }
  | { changes: Changes; id: "update"; kind: "update" }
  | { id: string; kind: "point"; point: Point }
  | { id: string; kind: "question"; question: SeenTraining["questions"][number] };

/**
 * What only a person can settle, in the order that saves them work: what isn't written, then a question whose answer
 * changes lessons, then what a document says and no lesson does. What's about something else comes last.
 */
export function listToSettle(
  training: SeenTraining,
  {
    changes = null,
    isAskedIfRight = false,
    points,
  }: {
    /** New versions of its lessons that wait for a yes. */
    changes?: Changes | null;
    /** The day came to ask whoever keeps it right. */
    isAskedIfRight?: boolean;
    points: readonly Point[];
  },
): ToSettle[] {
  const { editions, left, questions, state } = training;
  const [first] = editions;
  const hasFailed = first?.lessons.some(({ writing }) => writing === "failed") === true;
  const open = left.isUnchecked ? [] : points.filter((point) => point.state === "open");

  const isWritten = changes?.waiting.every(({ writing }) => writing === "written") === true;
  const hasUpdate = changes !== null && changes.waiting.length > 0 && isWritten;

  return [
    ...(hasFailed && first
      ? [{ id: "failed" as const, kind: "failed" as const, lessons: countToWrite(first) }]
      : []),
    ...questions
      .filter(({ answer }) => answer === null)
      .map((question) => ({ id: question.id, kind: "question" as const, question })),
    ...(hasUpdate && changes ? [{ changes, id: "update" as const, kind: "update" as const }] : []),
    ...(!hasFailed && waitsForCheck(training) && first?.waitingToWrite === 0
      ? [{ id: "unchecked" as const, kind: "unchecked" as const }]
      : []),
    ...(state === "retired" ? [] : open)
      .toSorted((a, b) => Number(a.isAside) - Number(b.isAside))
      .map((point) => ({ id: point.id, kind: "point" as const, point })),
    ...(isAskedIfRight ? [{ id: "stillRight" as const, kind: "stillRight" as const }] : []),
  ];
}
