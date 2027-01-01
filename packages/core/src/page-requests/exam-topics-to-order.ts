import "server-only";
import { db } from "@zoonk/db";
import { listOpeningTopics, listUnorderedSkills } from "../library/curriculum/skill-lesson-order";
import { listReadingPlans, planShared } from "./page-openings";

/**
 * Internal workflow bridge. The topics a new learner's plans open on from an exam's page whose
 * lessons have no order yet. A plan orders its own before it shows them, so a page that doesn't
 * would open on other lessons.
 */
export async function listExamTopicsToOrder(courseId: string): Promise<string[]> {
  const course = await db.query.courses.findFirst({
    columns: { landingPage: false },
    where: { id: courseId },
  });

  if (!course?.examId) {
    return [];
  }

  const plans = await listReadingPlans({ course, examId: course.examId });

  const topics = await Promise.all(
    plans.map(async (plan) => {
      const { graph } = plan;
      const goal = { kind: "exam" } as const;
      const items = await planShared(plan);

      return listUnorderedSkills({
        only: listOpeningTopics({ goal, items }),
        plan: { goal, graph, items, settings: {} },
      });
    }),
  );

  return [...new Set(topics.flat())].toSorted();
}
