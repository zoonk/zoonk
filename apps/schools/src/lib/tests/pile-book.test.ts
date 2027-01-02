import { type TestPile } from "@zoonk/core/schools/tests/see-pile";
import { describe, expect, it } from "vitest";
import { type PageRead } from "./pile";
import {
  EMPTY_BOOK,
  type PileBook,
  type PilePaper,
  answerAsked,
  countRead,
  listMissing,
  putBack,
  takePage,
} from "./pile-book";
import { getSheetPages } from "./sheet-pages";

const choice = (id: string) => ({ boxHeight: null, choices: 4, questionId: id, right: 1 });
const words = (id: string) => ({ boxHeight: 42, choices: 0, questionId: id, right: null });

const student = (enrollmentId: string) => ({
  enrollmentId,
  name: {
    full: `${enrollmentId} Full`,
    initials: enrollmentId[0] ?? "",
    kept: enrollmentId,
    short: enrollmentId,
  },
  personId: enrollmentId,
});

/** Three questions with circles and six to write fill a page, and the last question is alone on the second. */
const rows = [
  ...["q1", "q2", "q3"].map((id) => choice(id)),
  ...["w1", "w2", "w3", "w4", "w5", "w6"].map((id) => words(id)),
  choice("q4"),
];

const LAYOUTS = Object.fromEntries([["A", rows]]);
const SPARE = 10_000;

function makePaper(rowsRead: Record<number, number[]> = {}): PilePaper {
  const pile: TestPile = {
    className: "6A",
    isFirst: false,
    layouts: LAYOUTS,
    number: 1,
    paper: "a4",
    schoolId: "school",
    seenBy: "teacher",
    sheets: [
      ...["ana", "bo", "cy"].map((enrollmentId, index) => ({ enrollmentId, number: index + 1 })),
      { enrollmentId: null, number: SPARE },
    ].map((sheet) => ({ ...sheet, rowsRead: rowsRead[sheet.number] ?? [], variant: "A" })),
    students: ["ana", "bo", "cy"].map((id) => student(id)),
  };

  const pages = getSheetPages({ paper: pile, variant: "A" });
  return { pagesOf: Object.fromEntries([["A", pages]]), pile };
}

/** A page as the camera settled it, every circle on the right one, or with nothing on it. */
function pageOf(sheet: number, page: number, { isEmpty = false } = {}) {
  const numbers = page === 1 ? [1, 2, 3] : [10];

  const read: PageRead = {
    both: new Set(),
    choices: new Map(numbers.map((number) => [number, isEmpty ? null : 1])),
    nameStrip: null,
    page,
    pictures: new Map(),
    sheet,
    variant: "A",
  };

  return { doubts: [], read };
}

/** The pages in the order they're held up, with what each sent to the school. */
function readAll(
  paper: PilePaper,
  pages: readonly ReturnType<typeof pageOf>[],
  from: PileBook = EMPTY_BOOK,
) {
  return pages.reduce<{ book: PileBook; saved: string[] }>(
    ({ book, saved }, page) => {
      const step = takePage(paper, book, page);

      return {
        book: step.book,
        saved: [
          ...saved,
          ...step.saved.map(({ enrollmentId, read }) => `${enrollmentId} ${read.page}`),
        ],
      };
    },
    { book: from, saved: [] },
  );
}

const missingOf = (paper: PilePaper, book: PileBook) =>
  listMissing(paper, book).map(({ name, pages }) => [name.short, ...pages]);

describe("a pile of tests with more than one page", () => {
  it("puts pages in any order with their student, and says which one never came", () => {
    const paper = makePaper();

    const { book, saved } = readAll(paper, [
      pageOf(2, 2),
      pageOf(1, 1),
      pageOf(3, 1),
      pageOf(1, 2),
    ]);

    expect(saved).toStrictEqual(["bo 2", "ana 1", "cy 1", "ana 2"]);

    expect(missingOf(paper, book)).toStrictEqual([
      ["bo", 1],
      ["cy", 2],
    ]);

    expect(countRead(paper, book)).toMatchObject({ count: 1, of: 3, unread: [] });

    const last = takePage(paper, book, pageOf(2, 1));

    expect(last.shown).toMatchObject({ pages: { of: 2, read: 2 }, score: { got: 4, of: 4 } });
  });

  it("goes on another day from the pages the school has, and reads none of them twice", () => {
    const paper = makePaper({ 1: [1, 2, 3, 4, 5, 6, 7, 8, 9] });

    expect(missingOf(paper, EMPTY_BOOK)).toStrictEqual([["ana", 2]]);

    const again = takePage(paper, EMPTY_BOOK, pageOf(1, 1));

    expect(again).toMatchObject({ saved: [], shown: { isAgain: true } });

    // Its points aren't all known here, so it says none.
    expect(takePage(paper, EMPTY_BOOK, pageOf(1, 2))).toMatchObject({
      saved: [{ enrollmentId: "ana" }],
      shown: { pages: { of: 2, read: 2 }, score: null },
    });
  });

  it("keeps an empty page for the rest of its sheet, and asks only when all of it is empty", () => {
    const paper = makePaper();
    const isEmpty = true;
    const waiting = readAll(paper, [pageOf(1, 2, { isEmpty })]);

    expect(waiting).toMatchObject({ book: { asked: [] }, saved: [] });
    expect(missingOf(paper, waiting.book)).toStrictEqual([["ana", 1]]);
    expect(readAll(paper, [pageOf(1, 1)], waiting.book).saved).toStrictEqual(["ana 1", "ana 2"]);

    const { book } = readAll(paper, [pageOf(1, 1, { isEmpty })], waiting.book);

    expect(book.asked).toMatchObject([{ isBlank: true }]);

    const left = answerAsked(paper, book, (first) => ({ ...first, isBlank: false }));

    expect(left.saved.map(({ read }) => read.page)).toStrictEqual([1, 2]);
  });

  it("asks once whose a sheet with no name is, and asks again about the sheet with that student's name", () => {
    const paper = makePaper();
    const { book } = readAll(paper, [pageOf(SPARE, 1), pageOf(SPARE, 2)]);
    const named = answerAsked(paper, book, (first) => ({ ...first, enrollmentId: "ana" }));

    expect(named.saved.map(({ enrollmentId, read }) => [enrollmentId, read.page])).toStrictEqual([
      ["ana", 1],
      ["ana", 2],
    ]);

    // Somebody wrote on Ana's own sheet, and it wasn't Ana.
    expect(readAll(paper, [pageOf(1, 1)], named.book).book.asked).toMatchObject([
      { read: { sheet: 1 } },
    ]);

    expect(countRead(paper, named.book).unread).toMatchObject([
      { enrollmentId: "bo" },
      { enrollmentId: "cy" },
    ]);
  });

  it("reads again a sheet the school turned down", () => {
    const paper = makePaper();
    const { book } = readAll(paper, [pageOf(1, 1), pageOf(1, 2)]);

    expect(readAll(paper, [pageOf(1, 1)], putBack(book, 1)).saved).toStrictEqual(["ana 1"]);
  });
});
