import { type Task } from "@/lib/types";
import { type LessonCover } from "@zoonk/ai/tasks/lessons/_utils/normalize-lesson-covers";
import {
  type LessonCoversParams,
  generateLessonCovers,
} from "@zoonk/ai/tasks/lessons/lesson-covers";
import { LESSON_COVERS_CRITERIA, checkLessonCoversOutput } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const lessonCoversTask: Task<LessonCoversParams, LessonCover[]> = {
  codeChecks: checkLessonCoversOutput,
  criteria: LESSON_COVERS_CRITERIA,
  description:
    "Write what each lesson of a chapter shows on its cover: a picture from the library, one line, and the name of the set of lessons that starts there",
  generate: generateLessonCovers,
  id: "lesson-covers",
  name: "Lesson covers",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Every learner reads the cover before opening the lesson",
    reason:
      "It's written once per chapter and read by everyone who takes it, and a flat line loses the lesson",
    waits: "Prepared ahead in a workflow, before a learner reaches the chapter",
  },
  testCases: TEST_CASES,
};
