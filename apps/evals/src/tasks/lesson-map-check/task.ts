import { type Task } from "@/lib/types";
import { checkLessonMap } from "@zoonk/ai/tasks/images/lesson-map-check";
import { scorePictureCheck } from "../image-check/score";
import { type LessonMapCheckExpected, type LessonMapCheckInput, TEST_CASES } from "./test-cases";

type LessonMapCheckOutput = Awaited<ReturnType<typeof checkLessonMap>>["data"];

export const lessonMapCheckTask: Task<
  LessonMapCheckInput,
  LessonMapCheckOutput,
  LessonMapCheckExpected
> = {
  description: "Decide whether the places a lesson map names are the right ones",
  generate: checkLessonMap,
  id: "lesson-map-check",
  name: "Lesson map check",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code decides whether a map is shown or drawn again",
    reason: "A wrong map that passes teaches something false",
    waits: "Nobody, but a map isn't on its screen until the check ends",
  },
  score: scorePictureCheck,
  testCases: TEST_CASES,
};
