import { type TransactionClient, and, isSameId, or, param, preparedRead, prisma } from "@zoonk/db";
import { isWiderField } from "../goal-breadth";

const membership = prisma.orm.public.Course.fragment((courses) =>
  courses
    .select("format", "id", "productId", "targetLanguage", "visibility")
    .include("family", (families) =>
      families.select("id").include("courses", (editions) => editions.select("id")),
    ),
);

const readCourseGoals = preparedRead(
  { organizationId: param.uuidOrNull, userId: param.uuid },
  (values) =>
    prisma.orm.public.Goal.where({ status: "active", userId: values.userId })
      .where((goal, tools) =>
        and(
          isSameId(tools, goal.organizationId, values.organizationId),
          or(goal.primaryCourseId.isNotNull(), goal.sourceCourseId.isNotNull()),
          goal.kind.neq("explain"),
        ),
      )
      .orderBy([(goal) => goal.createdAt.asc(), (goal) => goal.id.asc()])
      .select("details", "id", "kind", "productId")
      .include("primaryCourse", (courses) => courses.with(membership))
      .include("sourceCourse", (courses) => courses.with(membership))
      .prepared.all(),
);

/**
 * Each course opens the newest active goal that started from or follows any of its editions. An
 * exam does not follow its subject courses, nor a bounded question its wider public field. A goal
 * started with a company is apart from the learner's own, whatever course both follow.
 */
export async function getCourseGoalIds(
  db: TransactionClient,
  { organizationId, userId }: { organizationId: string | null; userId: string },
) {
  const goals = await readCourseGoals({ organizationId, userId }, db);

  const matches = goals.flatMap((goal) =>
    [goal.primaryCourse, goal.sourceCourse].flatMap((course) =>
      course && (goal.kind !== "exam" || course.format === "exam") && !isWiderField(goal, course)
        ? (course.family?.courses ?? [course]).map(({ id }) => [id, goal.id] as const)
        : [],
    ),
  );

  return new Map(matches);
}
