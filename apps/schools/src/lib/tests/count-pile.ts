import { type WaitingSheet } from "@/offline/waiting-sheets";
import { type TestOnPaper } from "@zoonk/core/schools/tests/see-paper";
import { type SheetPage } from "@zoonk/paper-scan/layout-sheet";
import { type PageRead } from "./pile";

type Rows = TestOnPaper["layouts"][string];

/** One student's test as far as this phone has read it. */
export type ReadStudent = {
  got: number;
  of: number;
  pages: number[];
  variant: string;
  /** Boxes with something written in them. */
  waiting: number;
};

export const NOTHING_READ: ReadStudent = { got: 0, of: 0, pages: [], variant: "", waiting: 0 };

function listNumbers({ bubbles, written }: SheetPage): number[] {
  return [...bubbles, ...written].map(({ number }) => number);
}

/** Adds one page, by the key in the phone. A question whose key was wrong gives everyone its point. */
export function addPage({
  before,
  page,
  read: { choices, page: number, pictures, variant },
  rows,
}: {
  before: ReadStudent;
  page: SheetPage;
  read: PageRead;
  rows: Rows;
}): ReadStudent {
  const asked = listNumbers(page).flatMap((one) => {
    const row = rows[one - 1];
    return row && row.choices > 0 ? [{ number: one, right: row.right }] : [];
  });

  const right = asked.filter((one) => one.right === null || choices.get(one.number) === one.right);

  return {
    got: before.got + right.length,
    of: before.of + asked.length,
    pages: [...before.pages, number],
    variant,
    waiting: before.waiting + [...pictures.values()].filter(Boolean).length,
  };
}

/** The page as the school takes it. Its marks are places, and only what was written is a picture. */
export function toWaitingSheet({
  assignmentId,
  enrollmentId,
  page,
  paper,
  read,
}: {
  assignmentId: string;
  enrollmentId: string;
  page: SheetPage;
  paper: TestOnPaper;
  read: PageRead;
}): WaitingSheet {
  const rows = paper.layouts[read.variant] ?? [];
  const questionOf = (number: number) => rows[number - 1]?.questionId ?? "";

  return {
    className: paper.className,
    input: {
      answers: listNumbers(page).map((number) => ({
        choice: read.choices.get(number) ?? null,
        id: crypto.randomUUID(),
        picture: null,
        questionId: questionOf(number),
      })),
      assignmentId,
      at: new Date().toISOString(),
      by: paper.seenBy,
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
