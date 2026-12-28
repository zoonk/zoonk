import { type TransactionClient, asc, sameAs } from "@zoonk/db";
import { isWiderField } from "../goal-breadth";

const edition = {
  columns: { id: true },
  with: { listsCourses: { columns: { id: true } } },
} as const;

const family = { columns: {}, with: { courses: edition } } as const;

const membership = {
  columns: { format: true, id: true, productId: true, targetLanguage: true, visibility: true },
  with: {
    ...edition.with,
    family,
    listedAs: {
      columns: { format: true, id: true, targetLanguage: true },
      with: { ...edition.with, family },
    },
  },
} as const;

type Learner = { organizationId: string | null; userId: string };

function findActiveGoals(db: TransactionClient, { organizationId, userId }: Learner) {
  return db.query.goals.findMany({
    columns: { details: true, id: true, kind: true, productId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      OR: [
        { primaryCourseId: { isNotNull: true } },
        { sourceCourseId: { isNotNull: true } },
        { examBlueprintId: { isNotNull: true } },
      ],
      kind: { ne: "explain" },
      organizationId: sameAs(organizationId),
      status: "active",
      userId,
    },
    with: {
      examBlueprint: { columns: { identityKey: true } },
      primaryCourse: membership,
      sourceCourse: membership,
    },
  });
}

/** An exam's pages, whichever language's reading of its notice each was made from. */
async function listExamPages(db: TransactionClient, identityKeys: readonly string[]) {
  return identityKeys.length === 0
    ? []
    : db.query.courses.findMany({
        columns: { id: true },
        where: { examBlueprint: { identityKey: { in: [...identityKeys] } }, format: "exam" },
        with: { examBlueprint: { columns: { identityKey: true } } },
      });
}

type Membership = NonNullable<Awaited<ReturnType<typeof findActiveGoals>>[number]["primaryCourse"]>;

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
 * else one on a course the catalog lists as it, or on the one it's listed as. An exam opens from its own
 * page in any language, whether it started there or was typed, never from a subject course, nor a bounded question its wider public field. A goal started with a
 * company is apart from the learner's own, whatever course both follow.
 */
export async function getCourseGoalIds(db: TransactionClient, learner: Learner) {
  const goals = await findActiveGoals(db, learner);

  const followed = goals.flatMap((goal) =>
    [goal.primaryCourse, goal.sourceCourse].flatMap((course) =>
      course && goal.kind !== "exam" && !isWiderField(goal, course)
        ? [{ course, goalId: goal.id }]
        : [],
    ),
  );

  const pages = await listExamPages(
    db,
    goals.flatMap((goal) => goal.examBlueprint?.identityKey ?? []),
  );

  const exams = goals.flatMap((goal) =>
    pages
      .filter((page) => page.examBlueprint?.identityKey === goal.examBlueprint?.identityKey)
      .map((page) => [page.id, goal.id] as const),
  );

  return new Map([
    ...exams,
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
