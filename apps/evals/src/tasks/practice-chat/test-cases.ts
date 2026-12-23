import { type TestCase } from "@/lib/types";
import {
  PRACTICE_TRAINEES,
  type PracticeTrainee,
} from "@zoonk/ai/tasks/practice/play-practice-trainee";
import { type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";
import { READY_SITUATIONS } from "@zoonk/core/practice/ready/ready-situations";
import { pickScene } from "@zoonk/core/practice/scene";
import { LATE_CAKE_PAGE } from "../_fixtures/practice-pages";

export type PracticeChatCase = { language: string; scene: PracticeScene; trainee: PracticeTrainee };

const PAGES = [
  ...READY_SITUATIONS.map(({ id, language, page }) => ({ id, language, page })),
  { id: "late-cake", language: "pt", page: LATE_CAKE_PAGE },
];

/** Somebody good meets every secret of a page, since each has to be winnable. */
export const TEST_CASES: TestCase<unknown, PracticeChatCase>[] = PAGES.flatMap(
  ({ id, language, page }) =>
    PRACTICE_TRAINEES.flatMap((trainee) =>
      (trainee === "good" ? page.secrets : page.secrets.slice(0, 1)).map((_, index) => ({
        id: `${language}-${id}-${trainee}-${index + 1}`,
        userInput: { language, scene: pickScene({ page, timesBefore: index }), trainee },
      })),
    ),
);
