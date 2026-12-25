import { type CourseGetPayload, type TransactionClient } from "@zoonk/db";
import { isWiderField } from "../goal-breadth";

const edition = { id: true, listsCourses: { select: { id: true } } } as const;
const family = { select: { courses: { select: edition } } } as const;

const membership = {
  select: {
    ...edition,
    family,
    format: true,
    listedAs: { select: { ...edition, family, format: true, targetLanguage: true } },
    productId: true,
    targetLanguage: true,
    visibility: true,
  },
} as const;

type Membership = CourseGetPayload<typeof membership>;

function listEditions(course: Pick<Membership, "family" | "id" | "listsCourses">) {
  return course.family?.courses ?? [course];
}

/** The catalog's course in place of one of the same kind; a language's course isn't its exam's. */
function listListedEditions({ format, listedAs, targetLanguage }: Membership) {
  return listedAs?.format === format && listedAs.targetLanguage === targetLanguage
    ? listEditions(listedAs)
    : [];
}

/**
 * Each course opens the newest active goal that started from or follows any of its editions, or
 * else one on a course the catalog lists as it, or on the one it's listed as. An exam does not
 * follow its subject courses, nor a bounded question its wider public field. A goal started with a
 * company is apart from the learner's own, whatever course both follow.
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

  const followed = goals.flatMap((goal) =>
    [goal.primaryCourse, goal.sourceCourse].flatMap((course) =>
      course && (goal.kind !== "exam" || course.format === "exam") && !isWiderField(goal, course)
        ? [{ course, goalId: goal.id }]
        : [],
    ),
  );

  return new Map([
    ...followed.flatMap(({ course, goalId }) =>
      listEditions(course).flatMap(({ listsCourses }) =>
        listsCourses.map(({ id }) => [id, goalId] as const),
      ),
    ),
    ...followed.flatMap(({ course, goalId }) =>
      listListedEditions(course).map(({ id }) => [id, goalId] as const),
    ),
    ...followed.flatMap(({ course, goalId }) =>
      listEditions(course).map(({ id }) => [id, goalId] as const),
    ),
  ]);
}
