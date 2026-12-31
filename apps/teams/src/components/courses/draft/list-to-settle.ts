import { countToWrite } from "../count-to-write";
import { type SeenTraining } from "../course-draft";
import { waitsForCheck } from "../not-checked";
import { type Point } from "../place-link";

export type ToSettle =
  | { id: "failed"; kind: "failed"; lessons: number | undefined }
  | { id: "unchecked"; kind: "unchecked" }
  | { id: string; kind: "point"; point: Point }
  | { id: string; kind: "question"; question: SeenTraining["questions"][number] };

/**
 * What only a person can settle, in the order that saves them work: what isn't written, then a question whose answer
 * changes lessons, then what a document says and no lesson does. What's about something else comes last.
 */
export function listToSettle(training: SeenTraining, points: readonly Point[]): ToSettle[] {
  const { editions, left, questions, state } = training;
  const [first] = editions;
  const hasFailed = first?.lessons.some(({ writing }) => writing === "failed") === true;
  const open = left.isUnchecked ? [] : points.filter((point) => point.state === "open");

  return [
    ...(hasFailed && first
      ? [{ id: "failed" as const, kind: "failed" as const, lessons: countToWrite(first) }]
      : []),
    ...questions
      .filter(({ answer }) => answer === null)
      .map((question) => ({ id: question.id, kind: "question" as const, question })),
    ...(!hasFailed && waitsForCheck(training) && first?.waitingToWrite === 0
      ? [{ id: "unchecked" as const, kind: "unchecked" as const }]
      : []),
    ...(state === "retired" ? [] : open)
      .toSorted((a, b) => Number(a.isAside) - Number(b.isAside))
      .map((point) => ({ id: point.id, kind: "point" as const, point })),
  ];
}
