import { type TransactionClient, asc, sameAs } from "@zoonk/db";
import { isWiderField } from "../goal-breadth";

const membership = {
  columns: { format: true, id: true, productId: true, targetLanguage: true, visibility: true },
  with: { family: { columns: {}, with: { courses: { columns: { id: true } } } } },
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
  const goals = await db.query.goals.findMany({
    columns: { details: true, id: true, kind: true, productId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      OR: [{ primaryCourseId: { isNotNull: true } }, { sourceCourseId: { isNotNull: true } }],
      kind: { ne: "explain" },
      organizationId: sameAs(organizationId),
      status: "active",
      userId,
    },
    with: { primaryCourse: membership, sourceCourse: membership },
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
