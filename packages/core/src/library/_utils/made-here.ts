import "server-only";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { type LearnerScope, goalsOf } from "../../learner/_utils/learner-scope";
import { mistakesOf, visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { givenTo } from "../sources/own-sources";

/** What the identity key of the practice after a first stop adds to the stop's own. */
export const PRACTICE_KEY_END = ":practice";

export type ContentKind = "chapter" | "course" | "lesson" | "source";

/** A lesson written for a goal here is on its plan, opened it, or is in the course it follows. */
async function findGoalLessons({ ids, learner }: { ids: string[]; learner: LearnerScope }) {
  const goal = goalsOf(learner);

  return db.query.lessons.findMany({
    columns: { id: true },
    where: {
      OR: [
        { homeChapter: { homeCourse: { goals: goal } } },
        { openingGoals: goal },
        { planItems: { plan: { goal } } },
      ],
      id: { in: [...ids] },
    },
  });
}

/** One written for a mistake made here teaches a skill that has the mistake's own id, or its skill. */
async function findMistakeLessonIds({ ids, learner }: { ids: string[]; learner: LearnerScope }) {
  const taught = await db.query.lessonSkills.findMany({
    columns: { lessonId: true, skillId: true },
    where: { lessonId: { in: [...ids] }, skill: { ownerId: learner.userId } },
  });

  const skillIds = taught.map(({ skillId }) => skillId);

  const mistakes =
    skillIds.length === 0
      ? []
      : await db.query.mistakes.findMany({
          columns: { id: true, skillId: true },
          where: {
            ...visibleMistakeWhere,
            ...mistakesOf(learner),
            AND: [
              ...(mistakesOf(learner).AND ?? []),
              { OR: [{ id: { in: [...skillIds] } }, { skillId: { in: [...skillIds] } }] },
            ],
          },
        });

  const missed = new Set(mistakes.flatMap(({ id, skillId }) => [id, skillId]));
  return taught.flatMap(({ lessonId, skillId }) => (missed.has(skillId) ? [lessonId] : []));
}

/** The practice after a plan's first stop stays off the plan, so it's known by the stop it follows. */
async function findPracticeIds({ ids, learner }: { ids: string[]; learner: LearnerScope }) {
  const practices = await db.query.lessons.findMany({
    columns: { id: true, identityKey: true },
    where: { id: { in: [...ids] }, identityKey: { like: `%${PRACTICE_KEY_END}` } },
  });

  const followed = await Promise.all(
    practices.map(({ identityKey }) =>
      db.$count(
        tables.planItems,
        matching.planItems({
          lesson: { identityKey: identityKey.slice(0, -PRACTICE_KEY_END.length) },
          plan: { goal: goalsOf(learner) },
        }),
      ),
    ),
  );

  return practices.flatMap(({ id }, index) => (followed[index] ? [id] : []));
}

async function findLessonIds(input: { ids: string[]; learner: LearnerScope }): Promise<string[]> {
  const [planned, missed, practices] = await Promise.all([
    findGoalLessons(input),
    findMistakeLessonIds(input),
    findPracticeIds(input),
  ]);

  return [...planned.map(({ id }) => id), ...missed, ...practices];
}

/**
 * Which of someone's own private rows a company's site may open: those made in their study with that
 * company. The rest are theirs on zoonk.com alone, and the company's site never learns they exist.
 */
export async function findMadeHere({
  ids,
  kind,
  learner,
}: {
  ids: string[];
  kind: ContentKind;
  learner: LearnerScope;
}): Promise<Set<string>> {
  if (ids.length === 0) {
    return new Set();
  }

  const id = { in: ids };
  const select = { columns: { id: true } } as const;
  const course = { goals: goalsOf(learner) } satisfies Filter<"courses">;

  switch (kind) {
    case "chapter": {
      const rows = await db.query.chapters.findMany({
        ...select,
        where: { homeCourse: course, id },
      });

      return new Set(rows.map((row) => row.id));
    }
    case "course": {
      const rows = await db.query.courses.findMany({ ...select, where: { ...course, id } });
      return new Set(rows.map((row) => row.id));
    }
    case "lesson":
      return new Set(await findLessonIds({ ids, learner }));
    case "source": {
      const { organizationId, userId } = learner;

      const rows = await db.query.learnerSources.findMany({
        columns: { sourceId: true },
        where: { ...givenTo(organizationId), sourceId: id, userId },
      });

      return new Set(rows.map((row) => row.sourceId));
    }
    default:
      return kind satisfies never;
  }
}
