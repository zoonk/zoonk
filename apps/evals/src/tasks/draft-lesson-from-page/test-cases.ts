import { type TestCase } from "@/lib/types";
import { type DraftLessonFromPageParams } from "@zoonk/ai/tasks/brands/draft-lesson-from-page";
import { type ExpectedStep } from "../company-lesson-checks";

/** By the numbers the page gives its pictures. */
type PageStep = ExpectedStep & { pictures: readonly number[] };

export type PageCaseInput = Omit<DraftLessonFromPageParams, "page" | "pictures"> & {
  pageFolder: string;
  pictureCount: number;
};

export type PageExpected = {
  /** Pictures that show no step of the task, or only an obvious button. */
  leavesOut: readonly number[];
  screens: { max: number; min: number };
  steps: readonly PageStep[];
};

export const TEST_CASES: TestCase<PageExpected, PageCaseInput>[] = [
  {
    expected: {
      leavesOut: [5],
      screens: { max: 9, min: 4 },
      steps: [
        { name: "Where to add clips", pictures: [3] },
        { name: "Clips go on the timeline", pictures: [6] },
        { name: "Save the finished video", pictures: [16, 17] },
      ],
    },
    id: "en-first-video",
    userInput: {
      company: "KDE",
      language: "en",
      pageFolder: "kdenlive-en",
      pictureCount: 17,
      product: "Kdenlive",
      task: "Make your first video",
    },
  },
  {
    expected: {
      // The page's other tasks, and someone else's side of a share.
      leavesOut: [4, 5, 8, 9, 10],
      screens: { max: 6, min: 2 },
      steps: [{ name: "O que o link deixa fazer", pictures: [1, 2] }],
    },
    id: "pt-share-files",
    userInput: {
      company: "Nextcloud",
      language: "pt",
      pageFolder: "nextcloud-pt",
      pictureCount: 10,
      product: "Nextcloud",
      task: "Compartilhar um arquivo com um link",
    },
  },
  {
    expected: {
      leavesOut: [3, 4, 5, 8, 9, 10],
      screens: { max: 5, min: 2 },
      steps: [
        { name: "Onde fica Others with access", pictures: [6] },
        { name: "Quem compartilhou, nos três pontos", pictures: [7] },
      ],
    },
    id: "pt-who-has-access",
    userInput: {
      company: "Nextcloud",
      language: "pt",
      pageFolder: "nextcloud-pt",
      pictureCount: 10,
      product: "Nextcloud",
      task: "Ver quem tem acesso a um arquivo",
    },
  },
];
