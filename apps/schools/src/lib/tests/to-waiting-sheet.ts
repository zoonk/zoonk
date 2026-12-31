import { type WaitingSheet } from "@/offline/waiting-sheets";
import { type TestPile } from "@zoonk/core/schools/tests/see-pile";
import { type SettledPage, listNumbers } from "./pile-book";

/** The page as the school takes it. Its marks are places, and only what was written is a picture. */
export function toWaitingSheet({
  assignmentId,
  page: { enrollmentId, layout, read },
  pile,
}: {
  assignmentId: string;
  page: SettledPage;
  pile: TestPile;
}): WaitingSheet {
  const rows = pile.layouts[read.variant] ?? [];
  const questionOf = (number: number) => rows[number - 1]?.questionId ?? "";

  return {
    className: pile.className,
    input: {
      answers: listNumbers(layout).map((number) => ({
        choice: read.choices.get(number) ?? null,
        id: crypto.randomUUID(),
        ...(read.both.has(number) && { isBoth: true }),
        questionId: questionOf(number),
      })),
      assignmentId,
      at: new Date().toISOString(),
      by: pile.seenBy,
      enrollmentId,
      sheet: read.sheet,
    },
    key: crypto.randomUUID(),
    pictures: Object.fromEntries(
      [...read.pictures].flatMap(([number, picture]) =>
        picture ? [[questionOf(number), picture]] : [],
      ),
    ),
  };
}
