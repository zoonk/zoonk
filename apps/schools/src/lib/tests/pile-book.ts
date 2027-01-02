import { type TestPile } from "@zoonk/core/schools/tests/see-pile";
import { type SheetPage } from "@zoonk/paper-scan/layout-sheet";
import { type Doubt, type PageRead, type RowAnswer, answerDoubt, isUntouched } from "./pile";

/** The test being read, with where everything is on each page of each version. */
export type PilePaper = { pagesOf: Readonly<Record<string, SheetPage[]>>; pile: TestPile };

type Settled = { doubts: Doubt[]; read: PageRead };

/** Waiting for a person: whose it is, or what a row says. */
export type Asked = Settled & {
  /** Who a person said it's from. Null while nobody had to. */
  enrollmentId: string | null;
  /** Nothing is on any page of it, and only a person knows whether its student was there. */
  isBlank: boolean;
};

/** What this phone read of one sheet. */
type ReadSheet = {
  enrollmentId: string;
  got: number;
  of: number;
  pages: readonly number[];
  /** Boxes with something written in them. */
  waiting: number;
};

/** A pile as far as this phone got, by the number each sheet's code has. */
export type PileBook = {
  asked: readonly Asked[];
  /** Pages with nothing on them, of sheets nothing else was read of yet. */
  empty: ReadonlyMap<number, readonly PageRead[]>;
  sheets: ReadonlyMap<number, ReadSheet>;
};

/** One page nobody has a doubt about, on its way to the school. */
export type SettledPage = { enrollmentId: string; layout: SheetPage; read: PageRead };

export type ShownRead = {
  /** Read before, so nothing of it was added. */
  isAgain: boolean;
  name: TestPile["students"][number]["name"];
  personId: string;
  /** Pages of it here so far. */
  pages: { of: number; read: number };
  /** Null while another page of theirs is missing, when it wasn't all read now, and for a test that's no mark. */
  score: { got: number; of: number } | null;
  sheet: number;
  waiting: number;
};

type Step = {
  book: PileBook;
  /** The sheet is of somebody who isn't in this class. */
  isStranger?: true;
  saved: SettledPage[];
  /** Null when the page says nothing new to whoever holds the phone. */
  shown: ShownRead | null;
};

export const EMPTY_BOOK: PileBook = { asked: [], empty: new Map(), sheets: new Map() };

export function listNumbers({ bubbles, written }: SheetPage): number[] {
  return [...bubbles, ...written].map(({ number }) => number);
}

function findPrinted({ pile }: PilePaper, number: number) {
  return pile.sheets.find((sheet) => sheet.number === number);
}

function findStudent({ pile }: PilePaper, enrollmentId: string | null) {
  return pile.students.find((student) => student.enrollmentId === enrollmentId) ?? null;
}

function listPages(paper: PilePaper, number: number): SheetPage[] {
  return paper.pagesOf[findPrinted(paper, number)?.variant ?? ""] ?? [];
}

/** The pages of a sheet the school or this phone has. A page is in once all its rows are. */
function listPagesIn(paper: PilePaper, book: PileBook, number: number): number[] {
  const atSchool = new Set(findPrinted(paper, number)?.rowsRead);
  const here = new Set(book.sheets.get(number)?.pages);

  return listPages(paper, number).flatMap((layout) =>
    here.has(layout.page) || listNumbers(layout).every((row) => atSchool.has(row))
      ? [layout.page]
      : [],
  );
}

/** Whose sheet it is. Null for one with no name, or whose student wrote on another. */
export function findOwner(paper: PilePaper, book: PileBook, number: number): string | null {
  const here = book.sheets.get(number);
  const sheet = findPrinted(paper, number);

  if (here || !sheet || sheet.rowsRead.length > 0) {
    return here?.enrollmentId ?? sheet?.enrollmentId ?? null;
  }

  const hasAnother = [...book.sheets.values()].some(
    ({ enrollmentId }) => enrollmentId === sheet.enrollmentId,
  );

  return hasAnother || !findStudent(paper, sheet.enrollmentId) ? null : sheet.enrollmentId;
}

function show({
  book,
  isAgain,
  number,
  paper,
}: {
  book: PileBook;
  isAgain: boolean;
  number: number;
  paper: PilePaper;
}): ShownRead | null {
  const student = findStudent(paper, findOwner(paper, book, number));
  const here = book.sheets.get(number);
  const empty = book.empty.get(number)?.length ?? 0;
  const of = listPages(paper, number).length;
  const isAllHere = here?.pages.length === of && here.of > 0;

  return (
    student && {
      isAgain,
      name: student.name,
      pages: { of, read: listPagesIn(paper, book, number).length + empty },
      personId: student.personId,
      score: isAllHere && !isAgain && !paper.pile.isFirst ? { got: here.got, of: here.of } : null,
      sheet: number,
      waiting: here?.waiting ?? 0,
    }
  );
}

/** Adds a page by the key in the phone. A question whose key was wrong gives everyone its point. */
function addPage({
  before,
  page: { enrollmentId, layout, read },
  paper,
}: {
  before: ReadSheet | undefined;
  page: SettledPage;
  paper: PilePaper;
}): ReadSheet {
  const rows = paper.pile.layouts[read.variant] ?? [];

  const asked = listNumbers(layout).flatMap((number) => {
    const row = rows[number - 1];
    return row && row.choices > 0 ? [{ number, right: row.right }] : [];
  });

  const right = asked.filter(
    (one) => one.right === null || read.choices.get(one.number) === one.right,
  );

  return {
    enrollmentId,
    got: (before?.got ?? 0) + right.length,
    of: (before?.of ?? 0) + asked.length,
    pages: [...(before?.pages ?? []), read.page],
    waiting: (before?.waiting ?? 0) + [...read.pictures.values()].filter(Boolean).length,
  };
}

/** A page with no doubt left, and with it the empty ones of the same sheet that came before. */
function save({
  book,
  enrollmentId,
  paper,
  read,
}: {
  book: PileBook;
  enrollmentId: string;
  paper: PilePaper;
  read: PageRead;
}): Step {
  const { sheet: number } = read;
  const others = (book.empty.get(number) ?? []).filter(({ page }) => page !== read.page);

  const saved = [read, ...others].flatMap((one) => {
    const layout = listPages(paper, number).find(({ page }) => page === one.page);
    return layout ? [{ enrollmentId, layout, read: one }] : [];
  });

  const sheet = saved.reduce<ReadSheet | undefined>(
    (before, page) => addPage({ before, page, paper }),
    book.sheets.get(number),
  );

  const next = {
    ...book,
    empty: new Map([...book.empty].filter(([one]) => one !== number)),
    sheets: sheet ? new Map(book.sheets).set(number, sheet) : book.sheets,
  };

  return { book: next, saved, shown: show({ book: next, isAgain: false, number, paper }) };
}

/** Every page in line that needs nobody anymore, such as another page of a sheet somebody just put a name to. */
function goOn(paper: PilePaper, from: PileBook): Step {
  const step: Step = { book: from, saved: [], shown: null };

  for (const asked of from.asked) {
    const { doubts, isBlank, read } = asked;
    const { book } = step;
    const enrollmentId = asked.enrollmentId ?? findOwner(paper, book, read.sheet);
    const rest = { ...book, asked: book.asked.slice(1) };

    if (listPagesIn(paper, book, read.sheet).includes(read.page)) {
      step.book = rest;
    } else if (enrollmentId && doubts.length === 0 && !isBlank) {
      const next = save({ book: rest, enrollmentId, paper, read });
      step.book = next.book;
      step.saved.push(...next.saved);
      step.shown = next.shown;
    } else {
      break;
    }
  }

  return step;
}

/** Changes the page a person is asked about, and goes on as far as nobody is needed. */
export function answerAsked(
  paper: PilePaper,
  book: PileBook,
  change: (first: Asked) => Asked,
): Step {
  const [first, ...rest] = book.asked;
  return goOn(paper, { ...book, asked: first ? [change(first), ...rest] : [] });
}

export function answerRow(
  { answer, number }: { answer: RowAnswer; number: number },
  first: Asked,
): Asked {
  return {
    ...first,
    doubts: first.doubts.filter((doubt) => doubt.number !== number),
    read: answerDoubt({ answer, number, read: first.read }),
  };
}

/** Lets go of the page a person is asked about. For an empty sheet, of all of it: its student wasn't there. */
export function skipAsked(paper: PilePaper, book: PileBook): Step {
  const [first, ...rest] = book.asked;
  const left = first?.isBlank ? first.read.sheet : null;
  const empty = new Map([...book.empty].filter(([number]) => number !== left));
  return goOn(paper, { ...book, asked: rest, empty });
}

/** The school turned a sheet down, so it's back on the pile to be read again. */
export function putBack(book: PileBook, number: number): PileBook {
  return { ...book, sheets: new Map([...book.sheets].filter(([one]) => one !== number)) };
}

/**
 * One page that was read. What it still needs from a person goes in line, and the rest is saved at once. A page with
 * nothing on it says nothing alone: it waits for the others of its sheet, whatever order the pile is in, and when
 * they're all empty a person says whether its student was there.
 */
export function takePage(paper: PilePaper, book: PileBook, settled: Settled): Step {
  const { doubts, read } = settled;
  const { sheet: number } = read;
  const still = { book, saved: [], shown: null };
  const pagesIn = listPagesIn(paper, book, number);
  const enrollmentId = findOwner(paper, book, number);

  if (!findPrinted(paper, number) || (pagesIn.length > 0 && !findStudent(paper, enrollmentId))) {
    return { ...still, isStranger: true };
  }

  if (pagesIn.includes(read.page)) {
    return { ...still, shown: show({ book, isAgain: true, number, paper }) };
  }

  const asked: Asked = { ...settled, enrollmentId: null, isBlank: false };

  if (isUntouched(settled) && pagesIn.length === 0) {
    const others = (book.empty.get(number) ?? []).filter(({ page }) => page !== read.page);
    const empty = [...others, read];
    const next = { ...book, empty: new Map(book.empty).set(number, empty) };
    const isWhole = empty.length === listPages(paper, number).length;

    return isWhole && enrollmentId
      ? { ...still, book: { ...next, asked: [...book.asked, { ...asked, isBlank: true }] } }
      : { ...still, book: next, shown: show({ book: next, isAgain: false, number, paper }) };
  }

  return enrollmentId && doubts.length === 0
    ? save({ book, enrollmentId, paper, read })
    : { ...still, book: { ...book, asked: [...book.asked, asked] } };
}

/** Whose sheet has a page that never came, and which. */
export function listMissing(paper: PilePaper, book: PileBook) {
  return paper.pile.sheets.flatMap(({ number }) => {
    const seen = new Set([
      ...listPagesIn(paper, book, number),
      ...(book.empty.get(number) ?? []).map(({ page }) => page),
    ]);

    const student = findStudent(paper, findOwner(paper, book, number));

    const pages = listPages(paper, number).flatMap(({ page }) => (seen.has(page) ? [] : [page]));

    return student && seen.size > 0 && pages.length > 0
      ? [{ ...student, pages, sheet: number }]
      : [];
  });
}

/** How many students' tests are all here, and who has nothing read yet, for a sheet with no name. */
export function countRead(paper: PilePaper, book: PileBook) {
  const { sheets, students } = paper.pile;

  const begun = sheets.flatMap(({ number }) => {
    const read = listPagesIn(paper, book, number).length;
    const enrollmentId = findOwner(paper, book, number);
    return read > 0 ? [{ enrollmentId, isWhole: read === listPages(paper, number).length }] : [];
  });

  const whole = new Set(begun.flatMap((one) => (one.isWhole ? [one.enrollmentId] : [])));
  const hasSome = new Set(begun.map(({ enrollmentId }) => enrollmentId));

  return {
    count: students.filter(({ enrollmentId }) => whole.has(enrollmentId)).length,
    of: students.length,
    unread: students.filter(({ enrollmentId }) => !hasSome.has(enrollmentId)),
  };
}
