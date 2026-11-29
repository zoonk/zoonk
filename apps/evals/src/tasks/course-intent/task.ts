import { createChoiceEvaluation } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import {
  type CourseIntentParams,
  type CourseIntentSchema,
  classifyCourseIntent,
  courseIntentClassifier,
} from "@zoonk/ai/tasks/courses/course-intent";
import { type CourseIntentExpected, scoreCourseIntent } from "./scorer";
import { TEST_CASES } from "./test-cases";

export const courseIntentTask: Task<CourseIntentParams, CourseIntentSchema, CourseIntentExpected> =
  {
    description: "Classify prompts into unsafe, exam, question, learn, or ambiguous",
    evaluate: createChoiceEvaluation({
      classifier: courseIntentClassifier,
      toOutput: (intent) => ({ intent }),
    }),
    generate: classifyCourseIntent,
    id: "course-intent",
    name: "Course intent",
    priorities: {
      distribution: "private",
      first: "cost",
      reads: "Code declines unsafe goals in onboarding",
      reason: "Code checks the label; a miss costs a harmless extra step",
      waits: "A learner waits in the request",
    },
    score: scoreCourseIntent,
    testCases: TEST_CASES,
  };
