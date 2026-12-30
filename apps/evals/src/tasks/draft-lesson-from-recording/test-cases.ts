import { type TestCase } from "@/lib/types";
import { type DraftLessonFromRecordingParams } from "@zoonk/ai/tasks/brands/draft-lesson-from-recording";
import { type ExpectedStep } from "../company-lesson-checks";

type Seconds = readonly [from: number, to: number];

/** `during` is when its picture shows it. */
type RecordedStep = ExpectedStep & { during: Seconds; moves?: true };

export type RecordingCaseInput = Omit<DraftLessonFromRecordingParams, "frames"> & {
  recordingFile: string;
};

export type RecordingExpected = {
  /** Moments whose only news is a button that says what it does. */
  obvious: readonly { during: Seconds; name: string }[];
  /** When the finished result is on the picture. */
  result: readonly Seconds[];
  /** With the result. */
  screens: { max: number; min: number };
  /** What nobody would guess, so the lesson has to have it. */
  steps: readonly RecordedStep[];
};

export const TEST_CASES: TestCase<RecordingExpected, RecordingCaseInput>[] = [
  {
    expected: {
      obvious: [],
      result: [[60.5, 69.4]],
      screens: { max: 9, min: 6 },
      steps: [
        { during: [6, 16.4], moves: true, name: "Fold the right side in" },
        { during: [16.5, 27], moves: true, name: "Fold the left side in" },
        { during: [35, 41], moves: true, name: "Fold the top flap down" },
        { during: [41, 51.5], moves: true, name: "Fold the bottom flap up" },
        { during: [51.5, 64.5], moves: true, name: "Tuck one flap in the other" },
      ],
    },
    id: "en-fold-letter",
    userInput: {
      company: "Bermagui Local Post",
      language: "en",
      product: "Terragramme",
      recordingFile: "fold.mp4",
      seconds: 76,
      task: "Fold a Terragramme",
    },
  },
  {
    expected: {
      obvious: [
        { during: [30, 32.4], name: "Install" },
        { during: [55.5, 57.9], name: "OK on the warning" },
      ],
      result: [
        [50, 53.9],
        [58, 74],
      ],
      screens: { max: 7, min: 4 },
      steps: [
        {
          during: [16, 21.4],
          name: "Download is at the bottom of Add-ons",
          press: [0, 0.805, 0.24, 0.08],
        },
        {
          during: [22, 25],
          name: "Which kind of add-on to choose",
          press: [0.31, 0.665, 0.69, 0.075],
        },
        { during: [46, 74], name: "Where it is once it's installed" },
      ],
    },
    id: "en-install-add-on",
    userInput: {
      company: "Kodi",
      language: "en",
      product: "Kodi",
      recordingFile: "kodi.mp4",
      seconds: 74,
      task: "Install a video add-on",
    },
  },
  {
    expected: {
      obvious: [{ during: [27, 29.9], name: "Revisão" }],
      result: [
        [24, 27],
        [30, 33],
      ],
      screens: { max: 7, min: 4 },
      steps: [
        { during: [3, 5.9], name: "Escolher uma situação", press: [0.041, 0.245, 0.918, 0.053] },
        { during: [6, 11.9], name: "O que escrever sobre a situação" },
        { during: [18, 23.9], name: "O que fazer quando der branco" },
        { during: [30, 33], name: "O que vem depois da conversa" },
      ],
    },
    id: "pt-call",
    userInput: {
      company: "Zoonk",
      language: "pt",
      product: "Zoonk",
      recordingFile: "call-pt.mp4",
      seconds: 33,
      task: "Conversar com alguém em inglês",
    },
  },
  {
    expected: {
      obvious: [{ during: [18, 21], name: "The end of the practice" }],
      result: [[15, 21]],
      screens: { max: 6, min: 3 },
      steps: [
        { during: [3, 8.9], name: "Where the questions they missed are" },
        { during: [9, 17.9], name: "Answer it again" },
      ],
    },
    id: "en-fix-mistake",
    userInput: {
      company: "Zoonk",
      language: "en",
      product: "Zoonk",
      recordingFile: "mistake-en.mp4",
      seconds: 21,
      task: "Fix a mistake for good",
    },
  },
];
