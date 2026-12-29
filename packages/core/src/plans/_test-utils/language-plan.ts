import { plannedSkills } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { mockSession } from "../../_test-utils/mock-session";
import { createGoalPath } from "../create-goal-plan";
import { type PlanSettings } from "../path/plan-state";
import { unplannedGoalFixture } from "./plan-library";

/**
 * The plan of a learner starting a language from zero, over situations a course already teaches.
 */
export async function languagePlanFixture({
  aim = "A2",
  courseId,
  settings = {},
  situations,
  targetLanguage = "en",
}: {
  aim?: string;
  courseId: string;
  settings?: Partial<PlanSettings>;
  situations: readonly { id: string; lessons: number; name: string; round?: number }[];
  targetLanguage?: string;
}) {
  const user = await userFixture();

  const { goal, plan } = await unplannedGoalFixture({
    details: { level: "none", targetScore: aim },
    kind: "language",
    language: "pt",
    primaryCourseId: courseId,
    settings: { startDate: "2020-09-28", stopsAtAim: true, ...settings },
    targetLanguage,
    timezone: "UTC",
    userId: user.id,
  });

  mockSession(user.id);

  await createGoalPath({
    goalId: goal.id,
    graph: {
      skills: plannedSkills(
        situations.map((situation) => ({ ...situation, area: "Curso", courseIds: [courseId] })),
      ),
    },
  });

  return { goal, plan, user };
}
