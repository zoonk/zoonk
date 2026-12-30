import { readFile } from "node:fs/promises";
import path from "node:path";
import { summarizeChecks } from "@/lib/score";
import { type Task, type TaskCodeChecks } from "@/lib/types";
import { type Reasoning } from "@zoonk/ai/provider-options";
import {
  type RecordedLesson,
  type RecordedScreen,
  draftLessonFromRecording,
} from "@zoonk/ai/tasks/brands/draft-lesson-from-recording";
import { LESSON_CRITERIA, checkLessonWords, checkPress } from "../company-lesson-checks";
import { type RecordingCaseInput, type RecordingExpected, TEST_CASES } from "./test-cases";

const RECORDINGS = path.join(process.cwd(), "data", "recordings");

const isDuring = (screen: RecordedScreen, [from, to]: readonly [number, number]) =>
  screen.still >= from && screen.still <= to;

async function generate({
  recordingFile,
  ...input
}: RecordingCaseInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const data = new Uint8Array(await readFile(path.join(RECORDINGS, recordingFile)));
  return draftLessonFromRecording({ ...input, recording: { data, mediaType: "video/mp4" } });
}

const checkRecording: TaskCodeChecks<RecordingExpected> = ({ output, testCase }) => {
  const lesson = JSON.parse(output) as RecordedLesson;
  const { expected } = testCase;
  const [result, ...steps] = lesson.screens;

  if (!expected || !result) {
    throw new Error(`Test case ${testCase.id} has nothing to check.`);
  }

  const count = lesson.screens.length;

  const checks = [
    ...expected.steps.flatMap((step) => {
      const shown = steps.filter((screen) => isDuring(screen, step.during));

      return [
        { passed: shown.length > 0, problem: `Missing: ${step.name}` },
        ...(step.press ? [checkPress(step, shown)] : []),
        ...(step.moves
          ? [
              {
                passed: shown.length === 0 || shown.some(({ clip }) => clip !== null),
                problem: `Stands still: ${step.name}`,
              },
            ]
          : []),
      ];
    }),
    ...expected.obvious.map(({ during, name }) => ({
      passed: !steps.some((screen) => isDuring(screen, during)),
      problem: `A screen for an obvious press: ${name}`,
    })),
    {
      passed: expected.result.some((during) => isDuring(result, during)),
      problem: `The first screen isn't the result, at ${result.still} s`,
    },
    {
      passed: count >= expected.screens.min && count <= expected.screens.max,
      problem: `${count} screens`,
    },
    ...checkLessonWords(lesson),
  ];

  return summarizeChecks(checks);
};

export const draftLessonFromRecordingTask: Task<
  RecordingCaseInput,
  RecordedLesson,
  RecordingExpected
> = {
  codeChecks: checkRecording,
  criteria: LESSON_CRITERIA,
  description: "Draft a company's how-to lesson from a recording of someone doing the task",
  generate,
  id: "draft-lesson-from-recording",
  name: "Draft a lesson from a recording",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Someone at the company, who corrects it, then everyone who opens the lesson",
    reason: "A missed step or a ring on the wrong button costs them the time this is for saving",
    waits: "Whoever filmed it, for about a minute",
  },
  testCases: TEST_CASES,
};
