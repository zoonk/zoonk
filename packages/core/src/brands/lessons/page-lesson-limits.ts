import { withoutBold } from "@zoonk/utils/bold-parts";

/** What a lesson on a company's page holds, whoever makes it. Characters are counted without bold marks. */
export const PAGE_LESSON_LIMITS = {
  bars: 6,
  buttonWords: 30,
  cases: 6,
  codeLines: 250,
  fixes: 4,
  groups: 3,
  guesses: 2,
  line: 120,
  minBars: 2,
  minCases: 4,
  minGroups: 2,
  minScreens: 2,
  optionWords: 60,
  placePath: 4,
  tableColumns: 4,
  tableRows: 12,
  title: 70,
  whichPictures: 2,
  why: 160,
  words: 3,
} as const;

export const countCharacters = (text: string) => withoutBold(text).trim().length;
