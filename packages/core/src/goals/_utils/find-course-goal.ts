import { type TransactionClient } from "@zoonk/db";
import { isWiderField } from "../goal-breadth";

const membership = {
  select: {
    family: { select: { courses: { select: { id: true } } } },
    format: true,
    id: true,
    productId: true,
    targetLanguage: true,
    visibility: true,
  },
} as const;

/**
 * Each course opens the newest active goal that started from or follows any of its editions. An
 * exam does not follow its subject courses, nor a bounded question its wider public field. A goal
 * started with a company is apart from the learner's own, whatever course both follow.
 */
export async function getCourseGoalIds(
  db: TransactionClient,
  { organizationId, userId }: { organizationId: string | null; userId: string },
) {
  const goals = await db.goal.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      details: true,
      id: true,
      kind: true,
      primaryCourse: membership,
      productId: true,
      sourceCourse: membership,
    },
    where: {
      OR: [{ primaryCourseId: { not: null } }, { sourceCourseId: { not: null } }],
      kind: { not: "explain" },
      organizationId,
      status: "active",
      userId,
    },
  });

  const matches = goals.flatMap((goal) =>
    [goal.primaryCourse, goal.sourceCourse].flatMap((course) =>
      course && (goal.kind !== "exam" || course.format === "exam") && !isWiderField(goal, course)
        ? (course.family?.courses ?? [course]).map(({ id }) => [id, goal.id] as const)
        : [],
    ),
  );

  return new Map(matches);
}
