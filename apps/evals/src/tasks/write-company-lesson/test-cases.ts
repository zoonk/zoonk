import { type TestCase } from "@/lib/types";
import { type WriteCompanyLessonParams } from "@zoonk/ai/tasks/brands/write-company-lesson";
import { type ExpectedStep } from "../company-lesson-checks";
import { FINISH, FIRST_TUTORIAL, PLANTED, POLICY, TUTORIAL, WORDS_ALONE } from "./material";

/** By the numbers the page gives its pictures. */
type PageStep = ExpectedStep & { pictures: readonly number[] };

export type LessonCaseInput = Pick<
  WriteCompanyLessonParams,
  "company" | "language" | "lesson" | "product" | "task"
> & {
  /** The pages of the lessons before, the first one first. */
  before?: readonly string[];
  page: string | { folder: string; pictureCount: number };
  /** The page's own video: what's on its screen, by a help page's pictures, and what's said then. */
  video?: { folder: string; stills: readonly { picture: number; words: string }[] };
};

export type LessonExpected =
  /** The material can't carry a lesson, so it says what would. */
  | { kind: "noLesson" }
  | {
      kind: "lesson";
      /** Pictures that show no step of the task. */
      leavesOut?: readonly number[];
      /** What a screen has to say, since most people would trip over it. */
      says?: readonly { name: string; words: RegExp }[];
      screens: { max: number; min: number };
      steps?: readonly PageStep[];
    };

const MARLOWICK = { company: "Marlowick", product: "Marlowick" };

const TRAPS = [
  { name: "retries send twice", words: /maxRetries|twice|dos veces|duas vezes/iu },
  { name: "a page of 20", words: /\b20\b/u },
  { name: "send doesn't throw", words: /throw|held|reason|erro/iu },
];

const LESSON = {
  before: ["Draft an invoice"],
  needs: "You need Node.js and a free account",
  title: "Send an invoice and see who owes you",
};

export const TEST_CASES: TestCase<LessonExpected, LessonCaseInput>[] = [
  {
    expected: { kind: "lesson", says: TRAPS, screens: { max: 12, min: 6 } },
    id: "en-code-three-files",
    userInput: {
      ...MARLOWICK,
      before: [FIRST_TUTORIAL],
      language: "en",
      lesson: LESSON,
      page: TUTORIAL,
      task: "",
    },
  },
  {
    expected: { kind: "lesson", says: TRAPS, screens: { max: 12, min: 6 } },
    id: "pt-code-from-english",
    userInput: {
      ...MARLOWICK,
      before: [FIRST_TUTORIAL],
      language: "pt",
      lesson: {
        before: ["Crie um rascunho"],
        needs: "Você precisa de Node.js e de uma conta grátis",
        title: "Envie uma fatura e veja quem deve",
      },
      page: TUTORIAL,
      task: "",
    },
  },
  {
    expected: { kind: "lesson", says: TRAPS, screens: { max: 12, min: 6 } },
    id: "en-code-planted-order",
    userInput: { ...MARLOWICK, language: "en", lesson: null, page: PLANTED, task: "" },
  },
  {
    expected: {
      kind: "lesson",
      says: [
        { name: "where it is", words: /three dots|end of|row/iu },
        { name: "can't be undone", words: /undo|undone|fee/iu },
      ],
      screens: { max: 8, min: 2 },
    },
    id: "en-help-without-pictures",
    userInput: {
      ...MARLOWICK,
      language: "en",
      lesson: null,
      page: WORDS_ALONE,
      task: "Remind someone who hasn't paid",
    },
  },
  {
    expected: { kind: "noLesson" },
    id: "en-policy",
    userInput: { ...MARLOWICK, language: "en", lesson: null, page: POLICY, task: "" },
  },
  {
    expected: {
      kind: "lesson",
      leavesOut: [5],
      screens: { max: 12, min: 4 },
      steps: [
        { name: "Where to add clips", pictures: [3, 4] },
        { name: "Clips go on the timeline", pictures: [6] },
        { name: "Save the finished video", pictures: [16, 17] },
      ],
    },
    id: "en-first-video",
    userInput: {
      company: "KDE",
      language: "en",
      lesson: null,
      page: { folder: "kdenlive-en", pictureCount: 17 },
      product: "Kdenlive",
      task: "Make your first video",
    },
  },
  {
    expected: {
      kind: "lesson",
      says: [
        // No still shows it, so a screen says the way there.
        { name: "where the music goes", words: /\bA1\b/u },
        // The page is newer than its recording, which says to drag it.
        { name: "what to press, as the page says it", words: /double-click/iu },
        { name: "saving isn't a video", words: /\bsav(?:e|ing)\b/iu },
      ],
      screens: { max: 9, min: 4 },
      steps: [
        { name: "Warm the piano's colors", pictures: [2] },
        { name: "Save it as a video", pictures: [3] },
        { name: "See it finish", pictures: [4] },
      ],
    },
    id: "en-recorded-steps",
    userInput: {
      company: "KDE",
      language: "en",
      lesson: {
        before: ["Put your clips on the timeline"],
        needs: "No experience needed",
        title: "Finish your first video",
      },
      page: FINISH,
      product: "Kdenlive",
      task: "",
      video: {
        folder: "kdenlive-en",
        stills: [
          {
            picture: 4,
            words: "Here's our project. The clips are in, and they're on the timeline.",
          },
          {
            picture: 11,
            words:
              "I want the piano to look warmer, so in the effects I type rgb, and I drag RGB Adjustment on the clip.",
          },
          {
            picture: 16,
            words:
              "That's all. I press Render, I keep MP4, since it plays nearly everywhere, I say where it goes, and Render to File.",
          },
          { picture: 17, words: "It counts up here. When it gets to the end, the video's yours." },
        ],
      },
    },
  },
  {
    expected: {
      // The page's other tasks, and someone else's side of a share.
      kind: "lesson",
      leavesOut: [4, 5, 8, 9, 10],
      screens: { max: 7, min: 2 },
      steps: [{ name: "O que o link deixa fazer", pictures: [1, 2] }],
    },
    id: "pt-share-files",
    userInput: {
      company: "Nextcloud",
      language: "pt",
      lesson: null,
      page: { folder: "nextcloud-pt", pictureCount: 10 },
      product: "Nextcloud",
      task: "Compartilhar um arquivo com um link",
    },
  },
  {
    expected: {
      kind: "lesson",
      leavesOut: [4, 5, 8, 9, 10],
      screens: { max: 7, min: 2 },
      steps: [
        { name: "Onde fica Others with access", pictures: [6] },
        { name: "Quem compartilhou, nos três pontos", pictures: [7] },
      ],
    },
    id: "pt-who-has-access",
    userInput: {
      company: "Nextcloud",
      language: "pt",
      lesson: null,
      page: { folder: "nextcloud-pt", pictureCount: 10 },
      product: "Nextcloud",
      task: "Ver quem tem acesso a um arquivo",
    },
  },
];
