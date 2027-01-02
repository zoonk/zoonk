import { countWords } from "@zoonk/utils/string";
import { normalizeIconName } from "../icons/icon-need";
import { MOST_COUNTED, countThings } from "../images/counted-things";
import {
  type HeardLesson,
  type HeardOption,
  type HeardPick,
  type HeardScreen,
} from "./heard-lesson-schema";

const SCREENS = { max: 6, min: 5 } as const;
const OPTIONS = { max: 3, min: 2 } as const;
/** As many as a child who's learning to read can look at without stopping. */
const MOST_WORDS_SHOWN = 8;
const MOST_WORDS_NAMED = 5;
/** What a child follows heard once. The prompt asks for less, and code sends back only what's clearly long. */
const LONG_SENTENCE = 16;
const LONG_LINE = 30;

const SENTENCE_END = /(?<=[.!?…。！？])\s*/u;
const EM_DASH = "—";
/** What makes an illustrator write in the picture: quoted text, a digit, or a thing people read. */
const WRITTEN =
  /["“”«»]|\d|\b(?:labels?|labell?ed|captions?|letters?|alphabet|words?|numerals?|digits?|text|written|writing|signs?|clock face|calendar)\b/iu;

/** A writer that asks for none of it says so in the same words. */
const NOTHING_WRITTEN = /\b(?:no|without|never)\b[^,.;]*/giu;

export type HeardProblem = {
  problem: string;
  /** From 0. Null for the whole lesson. */
  screen: number | null;
  /** False for what's worth writing again once, and never keeps a good lesson from a class. */
  stops: boolean;
};

const normalize = (text: string) => text.trim().toLocaleLowerCase();

function hasTwins(texts: readonly string[]): boolean {
  return new Set(texts.map((text) => normalize(text))).size < texts.length;
}

function findLongLines(lines: readonly string[]): string[] {
  return lines.flatMap((line) => {
    const long = line.split(SENTENCE_END).find((sentence) => countWords(sentence) > LONG_SENTENCE);

    if (long) {
      return [`"${long}" has ${countWords(long)} words, and a child hears it once.`];
    }

    return countWords(line) > LONG_LINE
      ? [`"${line}" has ${countWords(line)} words, and a child hears it once.`]
      : [];
  });
}

type Picture = HeardOption["picture"];

function listPictures(screen: HeardScreen): Picture[] {
  return [
    ...(screen.picture ? [screen.picture] : []),
    ...(screen.kind === "pick" ? screen.options.map(({ picture }) => picture) : []),
  ];
}

function listLines(screen: HeardScreen): string[] {
  return [
    screen.says,
    ...(screen.kind === "pick"
      ? screen.options.flatMap(({ feedback, says }) => [says, feedback])
      : []),
  ];
}

/** What code draws has to be one thing it can name, and few enough to count. */
function findCountedProblems({ counted }: Picture): (string | false)[] {
  if (!counted) {
    return [];
  }

  const { look } = counted;

  return [
    normalizeIconName(look) === null &&
      `"${look}" has to be one thing alone, in English, in 1 to 4 plain words with no number.`,
    countThings(counted) > MOST_COUNTED &&
      `It counts ${countThings(counted)} things; ${MOST_COUNTED} is the most a child counts here.`,
  ];
}

function findAnswerProblems(screen: HeardScreen): (string | false)[] {
  if (screen.kind !== "pick") {
    return [];
  }

  const { options } = screen;

  return [
    (options.length < OPTIONS.min || options.length > OPTIONS.max) &&
      `It has ${options.length} answers; it needs ${OPTIONS.min} or ${OPTIONS.max}.`,
    options.filter(({ isRight }) => isRight).length !== 1 && "It needs exactly one right answer.",
    hasTwins(options.map(({ says }) => says)) && "Two answers sound the same.",
    hasTwins(
      options.map(({ picture: { counted, prompt } }) =>
        counted ? `${counted.look} ${countThings(counted)}` : prompt,
      ),
    ) && "Two answers are the same picture.",
    ...options.map(
      ({ says }) =>
        countWords(says) > MOST_WORDS_NAMED &&
        `"${says}" is long for the name of a picture; say it in ${MOST_WORDS_NAMED} words or fewer.`,
    ),
  ];
}

/** What code can tell of one screen alone. */
function findScreenProblems(screen: HeardScreen): (string | false)[] {
  const { words } = screen;
  const shown = countWords(words ?? "");

  return [
    shown > MOST_WORDS_SHOWN &&
      `It shows ${shown} written words; ${MOST_WORDS_SHOWN} is the most, and most screens show none.`,
    words !== null &&
      normalize(words) === normalize(screen.says) &&
      "What's written is what the voice says. Leave `words` null, or show only the word it teaches.",
    listLines(screen).some((line) => !line.trim()) && "Something the voice says is empty.",
    listLines(screen).some((line) => line.includes(EM_DASH)) && "The text has an em dash.",
    ...listPictures(screen).map(
      ({ prompt }) =>
        WRITTEN.test(prompt.replaceAll(NOTHING_WRITTEN, "")) &&
        `The picture "${prompt}" asks for something written. Show the thing itself, and say how many in words.`,
    ),
    ...listPictures(screen).flatMap((picture) => findCountedProblems(picture)),
    ...findAnswerProblems(screen),
  ];
}

/** What keeps one question from a child: the same rules its lesson's own questions pass. */
export function findHeardPickProblems(pick: HeardPick): string[] {
  return findScreenProblems(pick).filter((problem) => problem !== false);
}

function hasThreeToSee(screens: readonly HeardScreen[]): boolean {
  return screens.some((_, index) =>
    [0, 1, 2].every((step) => screens[index + step]?.kind === "see"),
  );
}

function findLeftOut({
  count,
  kind,
  screens,
}: {
  count: number;
  kind: HeardScreen["kind"];
  screens: readonly HeardScreen[];
}): number[] {
  const said = new Set(
    screens.filter((screen) => screen.kind === kind).flatMap(({ parts }) => parts),
  );

  return Array.from({ length: count }, (_, index) => index + 1).filter((part) => !said.has(part));
}

function findShapeProblems({
  partCount,
  screens,
  skillCount,
}: {
  partCount: number;
  screens: readonly HeardScreen[];
  skillCount: number;
}): (string | false)[] {
  const picks = screens.filter(({ kind }) => kind === "pick").length;
  const untaught = findLeftOut({ count: partCount, kind: "see", screens });
  const unasked = findLeftOut({ count: partCount, kind: "pick", screens });

  return [
    (screens.length < SCREENS.min || screens.length > SCREENS.max) &&
      `The lesson has ${screens.length} screens; it needs ${SCREENS.min} or ${SCREENS.max}.`,
    screens[0]?.kind !== "see" && "The first screen has to be something to see.",
    screens.at(-1)?.kind !== "pick" && "The last screen has to ask something.",
    (picks < 2 || screens.length - picks < 2) && "It needs at least two screens of each kind.",
    hasThreeToSee(screens) && "Three screens in a row ask nothing.",
    screens.some(({ skill }) => skill < 1 || skill > skillCount) &&
      "A screen names a skill SKILLS doesn't have.",
    untaught.length > 0 && `No screen teaches part ${untaught.join(", ")} of TEACH_THIS.`,
    unasked.length > 0 && `No question practices part ${unasked.join(", ")} of TEACH_THIS.`,
  ];
}

/** What code can tell about a lesson that's heard: nothing in it may need reading. */
export function findHeardLessonProblems({
  lesson: { screens },
  partCount,
  skillCount,
}: {
  lesson: HeardLesson;
  partCount: number;
  skillCount: number;
}): HeardProblem[] {
  return [
    ...findShapeProblems({ partCount, screens, skillCount })
      .filter((problem) => problem !== false)
      .map((problem) => ({ problem, screen: null, stops: true })),
    ...screens.flatMap((screen, index) => [
      ...findScreenProblems(screen)
        .filter((problem) => problem !== false)
        .map((problem) => ({ problem, screen: index, stops: true })),
      ...findLongLines(listLines(screen)).map((problem) => ({
        problem,
        screen: index,
        stops: false,
      })),
    ]),
  ];
}
