import { withoutBold } from "@zoonk/utils/bold-parts";

/** What a lesson on a company's page holds, whoever makes it. Characters are counted without bold marks. */
export const PAGE_LESSON_LIMITS = {
  bars: 6,
  buttonWords: 30,
  codeLines: 250,
  fixes: 4,
  line: 120,
  minBars: 2,
  minScreens: 2,
  optionWords: 60,
  screensWithoutPicture: 3,
  title: 70,
  whichPictures: 2,
  why: 160,
} as const;

export const countCharacters = (text: string) => withoutBold(text).trim().length;
