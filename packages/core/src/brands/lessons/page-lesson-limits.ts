import { withoutBold } from "@zoonk/utils/bold-parts";

/** What a lesson on a company's page holds, whoever makes it. Characters are counted without bold marks. */
export const PAGE_LESSON_LIMITS = {
  bars: 6,
  buttonWords: 30,
  line: 120,
  minBars: 2,
  minScreens: 2,
  optionWords: 60,
  /** The most screens of a why that show no real picture: a guess, bars, a comparison. */
  screensWithoutPicture: 3,
  title: 70,
  /** Pictures to tell apart in “Which is right?”. */
  whichPictures: 2,
} as const;

/** As a page's limits count them. */
export const countCharacters = (text: string) => withoutBold(text).trim().length;
