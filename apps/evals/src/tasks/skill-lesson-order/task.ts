import { type Task } from "@/lib/types";
import {
  type SkillLessonOrderParams,
  orderSkillLessons,
} from "@zoonk/ai/tasks/curriculum/skill-lesson-order";
import { type SkillLessonOrderExpected, scoreSkillLessonOrder } from "./scorer";
import { TEST_CASES } from "./test-cases";

type SkillLessonOrderOutput = Awaited<ReturnType<typeof orderSkillLessons>>["data"];

export const skillLessonOrderTask: Task<
  SkillLessonOrderParams,
  SkillLessonOrderOutput,
  SkillLessonOrderExpected
> = {
  description:
    "Order a skill's lessons, the ones it needs most first, so a plan with room for a few takes the right ones",
  generate: orderSkillLessons,
  id: "skill-lesson-order",
  name: "Skill lesson order",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code takes each plan's lessons from the top of the order",
    reason:
      "Each skill is ordered once and every plan reuses it, so a wrong pick lasts and a call costs little",
    waits: "A learner waits once per skill, while their plan is built",
  },
  score: scoreSkillLessonOrder,
  testCases: TEST_CASES,
};
