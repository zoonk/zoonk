import { type Task, type TaskCodeChecks } from "@/lib/types";
import { findHeardLessonProblems } from "@zoonk/ai/tasks/schools/heard-lesson-checks";
import { type HeardLesson } from "@zoonk/ai/tasks/schools/heard-lesson-schema";
import {
  type WriteHeardLessonParams,
  writeHeardLesson,
} from "@zoonk/ai/tasks/schools/write-heard-lesson";
import { TEST_CASES } from "./test-cases";

const checkLesson: TaskCodeChecks<never> = ({ output, testCase }) => {
  const { curriculum, skills } = testCase.userInput as WriteHeardLessonParams;

  const problems = findHeardLessonProblems({
    lesson: JSON.parse(output) as HeardLesson,
    partCount: curriculum?.parts.length ?? 0,
    skillCount: skills.length,
  }).map(({ problem }) => problem);

  return { judgedOutput: output, passed: problems.length === 0 ? 1 : 0, problems, total: 1 };
};

export const writeHeardLessonTask: Task<WriteHeardLessonParams, HeardLesson, never> = {
  codeChecks: checkLesson,
  criteria: [
    {
      expectations:
        "Cover every written word and do it as a child of 6 who hears each line once. Notice a question you'd have to remember something for, two answers that could both be right, and one only its words give away.",
      id: "wordsCovered",
      label: "Can be done with the words covered",
    },
    {
      expectations:
        "Read only what the voice says, out loud. Notice a line too long to follow, a symbol, a letter alone, a place on the screen, baby talk, and feedback that tells which one is right after a miss.",
      id: "soundsRight",
      label: "Sounds like somebody sitting beside them",
    },
    {
      expectations:
        "Picture each drawing at the size of a thumb. Notice anything written in one, two that look alike, and one a child could call something else.",
      id: "picturesDecide",
      label: "The pictures decide the answer",
    },
  ],
  description:
    "Write a whole lesson for children who don't read yet, planned and written in one call",
  generate: writeHeardLesson,
  id: "write-heard-lesson",
  name: "Write a lesson that's heard",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Nobody: a child hears it, alone",
    reason: "Every school that teaches the item gives this one",
    waits: "Nobody: it's written ahead with the class",
  },
  testCases: TEST_CASES,
};
