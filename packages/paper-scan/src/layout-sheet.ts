export type Paper = "a4" | "letter";

export type SheetQuestion = {
  number: number;
  /** Room for the question's own words, in millimeters. Without it, only the answer is printed. */
  wordsHeight?: number;
} & ({ boxHeight: number } | { choices: number });

export type Box = { height: number; width: number; x: number; y: number };

export type Bubble = { x: number; y: number };

export type SheetPage = {
  /** Middle of each bubble by question, in millimeters from the page's top left. */
  bubbles: { bubbles: Bubble[]; number: number; words: Box }[];
  code: Box;
  corners: Box[];
  /** Free for the school, the student's name and the test. */
  header: Box;
  height: number;
  page: number;
  paper: Paper;
  width: number;
  written: { box: Box; number: number; words: Box }[];
};

export const BUBBLE_RADIUS = 2.4;
export const CODE_COLUMNS = 14;
export const CODE_ROWS = 12;
export const MAX_CHOICES = 6;

const PAPER_SIZE = { a4: { height: 297, width: 210 }, letter: { height: 279.4, width: 215.9 } };

/** Far enough in for printers that can't reach a page's edge. */
const EDGE = 9;
const CORNER = 10;
const GAP = 4;
const CODE_CELL = 1.8;
const HEADER = CODE_ROWS * CODE_CELL;
const BODY_TOP = EDGE + HEADER + 2 * GAP;
const BODY_EDGE = EDGE + 3;
export const ROW = 9;
export const BUBBLE_STEP = 7.6;
const NUMBER_WIDTH = 9;
const COLUMN_GAP = 10;
const MAX_COLUMNS = 3;
const BLOCK_GAP = 5;

type Size = { height: number; width: number };
type Cursor = { pages: Pick<SheetPage, "bubbles" | "written">[]; y: number };

/**
 * As many pages as the questions need, and up to 60 short ones on a page. Questions with no words
 * stand in columns, counted down, with each number beside its bubbles.
 */
export function layoutSheet({
  paper,
  questions,
}: {
  paper: Paper;
  questions: readonly SheetQuestion[];
}): SheetPage[] {
  const size = PAPER_SIZE[paper];
  const bottom = size.height - EDGE - CORNER - GAP;
  const blocks = splitBlocks(questions);

  const attempts = Array.from({ length: MAX_COLUMNS }, (_, i) =>
    placeBlocks({ blocks, bottom, columns: i + 1, size }),
  );

  const placed = attempts.find((pages) => pages.length === 1) ?? attempts.at(-1)!;

  return placed.map((page, i) => ({ ...page, ...frameOf(paper), page: i + 1 }));
}

type Block =
  | { kind: "answers"; questions: ChoiceQuestion[] }
  | { kind: "one"; question: SheetQuestion };

type ChoiceQuestion = Extract<SheetQuestion, { choices: number }>;

function splitBlocks(questions: readonly SheetQuestion[]): Block[] {
  const blocks: Block[] = [];

  for (const question of questions) {
    const last = blocks.at(-1);

    if ("boxHeight" in question || question.wordsHeight) {
      blocks.push({ kind: "one", question });
    } else if (last?.kind === "answers") {
      last.questions.push(question);
    } else {
      blocks.push({ kind: "answers", questions: [question] });
    }
  }

  return blocks;
}

function placeBlocks({
  blocks,
  bottom,
  columns,
  size,
}: {
  blocks: Block[];
  bottom: number;
  columns: number;
  size: Size;
}) {
  const cursor: Cursor = { pages: [{ bubbles: [], written: [] }], y: BODY_TOP };

  for (const block of blocks) {
    if (block.kind === "answers") {
      placeAnswers({ bottom, columns, cursor, questions: block.questions, size });
    } else {
      placeOne({ bottom, cursor, question: block.question, size });
    }
  }

  return cursor.pages;
}

function placeAnswers({
  bottom,
  columns,
  cursor,
  questions,
  size,
}: {
  bottom: number;
  columns: number;
  cursor: Cursor;
  questions: ChoiceQuestion[];
  size: Size;
}) {
  const width = NUMBER_WIDTH + BUBBLE_STEP * Math.max(...questions.map(({ choices }) => choices));
  const wide = columns * width + (columns - 1) * COLUMN_GAP;
  const start = columns === 1 ? BODY_EDGE : (size.width - wide) / 2;
  let next = 0;

  while (next < questions.length) {
    const left = questions.length - next;
    const rows = Math.min(Math.floor((bottom - cursor.y) / ROW), Math.ceil(left / columns));

    if (rows < 1) {
      startPage(cursor);
    } else {
      for (const [i, question] of questions.slice(next, next + rows * columns).entries()) {
        const x = start + Math.floor(i / rows) * (width + COLUMN_GAP);
        const y = cursor.y + (i % rows) * ROW;

        cursor.pages.at(-1)!.bubbles.push(bubbleRow({ question, x: x + NUMBER_WIDTH, y }));
      }

      next += rows * columns;
      cursor.y += rows * ROW + BLOCK_GAP;
    }
  }
}

function placeOne({
  bottom,
  cursor,
  question,
  size,
}: {
  bottom: number;
  cursor: Cursor;
  question: SheetQuestion;
  size: Size;
}) {
  const wordsHeight = Math.max(question.wordsHeight ?? 0, ROW);
  const height = wordsHeight + ("boxHeight" in question ? question.boxHeight : 0);

  if (height > bottom - BODY_TOP) {
    throw new RangeError(`Question ${question.number} is taller than a page.`);
  }

  if (height > bottom - cursor.y) {
    startPage(cursor);
  }

  const { y } = cursor;
  const page = cursor.pages.at(-1)!;
  const width = size.width - 2 * BODY_EDGE;
  const words = { height: wordsHeight, x: BODY_EDGE + NUMBER_WIDTH, y };

  if ("boxHeight" in question) {
    page.written.push({
      box: { height: question.boxHeight, width, x: BODY_EDGE, y: y + wordsHeight },
      number: question.number,
      words: { ...words, width: width - NUMBER_WIDTH },
    });
  } else {
    const answersWidth = question.choices * BUBBLE_STEP;
    const row = bubbleRow({ question, x: BODY_EDGE + width - answersWidth, y });

    page.bubbles.push({ ...row, words: { ...words, width: width - NUMBER_WIDTH - answersWidth } });
  }

  cursor.y += height + ("boxHeight" in question ? BLOCK_GAP : 0);
}

function startPage(cursor: Cursor) {
  cursor.pages.push({ bubbles: [], written: [] });
  cursor.y = BODY_TOP;
}

/** `x` is where the bubbles start. */
function bubbleRow({ question, x, y }: { question: ChoiceQuestion; x: number; y: number }) {
  const { choices, number } = question;

  if (choices < 2 || choices > MAX_CHOICES) {
    throw new RangeError(`A question has 2 to ${MAX_CHOICES} choices, not ${choices}.`);
  }

  return {
    bubbles: Array.from({ length: choices }, (_, i) => ({
      x: x + (i + 0.5) * BUBBLE_STEP,
      y: y + ROW / 2,
    })),
    number,
    words: { height: ROW, width: 0, x, y },
  };
}

/** What every page of a paper size has in the same place. */
export function frameOf(paper: Paper): Omit<SheetPage, "bubbles" | "page" | "written"> {
  const { height, width } = PAPER_SIZE[paper];
  const right = width - EDGE - CORNER;
  const low = height - EDGE - CORNER;
  const codeWidth = CODE_COLUMNS * CODE_CELL;
  const codeX = right - GAP - codeWidth;
  const headerX = EDGE + CORNER + GAP;

  return {
    code: { height: HEADER, width: codeWidth, x: codeX, y: EDGE },
    corners: [
      { height: CORNER, width: CORNER, x: EDGE, y: EDGE },
      { height: CORNER, width: CORNER, x: right, y: EDGE },
      { height: CORNER, width: CORNER, x: right, y: low },
      { height: CORNER, width: CORNER, x: EDGE, y: low },
    ],
    header: { height: HEADER, width: codeX - GAP - headerX, x: headerX, y: EDGE },
    height,
    paper,
    width,
  };
}
