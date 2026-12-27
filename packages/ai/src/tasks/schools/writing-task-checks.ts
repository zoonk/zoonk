import { countWords } from "@zoonk/utils/string";
import { type ContentStage } from "../_utils/stage";
import { type TextToReadFirst, type WrittenTask } from "./writing-task-schema";

const MOST_TEXTS = 2;
/** What a class reads in a couple of minutes before it writes, at the age each was written for. */
const LONG_TEXT: Record<ContentStage | "everyoneElse", number> = {
  children: 140,
  everyoneElse: 300,
  firstReaders: 60,
  youngTeens: 220,
};
/** What somebody holds in their head while they write. */
const LONG_REQUEST = 110;
const LINK = /https?:|www\./u;
const EM_DASH = "—";

type TaskPiece = "request" | "texts";

export type TaskProblem = {
  piece: TaskPiece;
  problem: string;
  /** False for what's worth writing again once, and never keeps a good one from a teacher. */
  stops: boolean;
};

function hasRepeats(texts: readonly TextToReadFirst[]): boolean {
  const numbers = texts.flatMap((text) => (text.from === "shelf" ? [text.number] : []));
  return new Set(numbers).size < numbers.length;
}

function findTextProblems({
  shelfSize,
  stage,
  texts,
}: {
  shelfSize: number;
  stage: ContentStage | null;
  texts: readonly TextToReadFirst[];
}): TaskProblem[] {
  const own = texts.flatMap((text) => (text.from === "ours" ? [text] : []));
  const most = LONG_TEXT[stage ?? "everyoneElse"];
  const isOnShelf = (number: number) => number >= 1 && number <= shelfSize;

  const stops = [
    (texts.length === 0 || texts.length > MOST_TEXTS) &&
      `It has ${texts.length} texts to read first; it needs 1 or ${MOST_TEXTS}.`,
    texts.some((text) => text.from === "shelf" && !isOnShelf(text.number)) &&
      "It names a text SHELF doesn't have.",
    hasRepeats(texts) && "It gives the same text twice.",
    own.some(({ text, title }) => !text.trim() || !title.trim()) &&
      "A text to read first is empty or has no title.",
    own.some(({ text }) => LINK.test(text)) && "A text to read first has a link.",
  ].filter((problem) => problem !== false);

  const long = own
    .filter(({ text }) => countWords(text) > most)
    .map(
      ({ text, title }) =>
        `"${title}" has ${countWords(text)} words, and this age reads ${most} before writing.`,
    );

  return [
    ...stops.map((problem) => ({ piece: "texts" as const, problem, stops: true })),
    ...long.map((problem) => ({ piece: "texts" as const, problem, stops: false })),
  ];
}

/** What code can tell about something to write. */
export function findWritingTaskProblems({
  shelfSize,
  stage,
  task: { request, texts, title },
}: {
  /** How many texts of our library its writer could pick from. */
  shelfSize: number;
  stage: ContentStage | null;
  task: WrittenTask;
}): TaskProblem[] {
  const words = countWords(request);

  const stops = [
    (!request.trim() || !title.trim()) && "It needs a title and a request.",
    LINK.test(request) && "The request has a link.",
    `${title} ${request}`.includes(EM_DASH) && "The title or the request has an em dash.",
  ].filter((problem) => problem !== false);

  return [
    ...stops.map((problem) => ({ piece: "request" as const, problem, stops: true })),
    ...(words > LONG_REQUEST
      ? [
          {
            piece: "request" as const,
            problem: `The request has ${words} words; students keep ${LONG_REQUEST} in mind while they write.`,
            stops: false,
          },
        ]
      : []),
    ...findTextProblems({ shelfSize, stage, texts }),
  ];
}
