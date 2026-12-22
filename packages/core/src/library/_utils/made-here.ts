import "server-only";
import { prisma } from "@zoonk/db";
import { type LearnerScope, goalsOf } from "../../learner/_utils/learner-scope";
import { mistakesOf, visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { givenTo } from "../sources/own-sources";

/** What the identity key of the practice after a first stop adds to the stop's own. */
export const PRACTICE_KEY_END = ":practice";

export type ContentKind = "chapter" | "course" | "lesson" | "source";

/** A lesson written for a goal here is on its plan, opened it, or is in the course it follows. */
async function findGoalLessons({ ids, learner }: { ids: string[]; learner: LearnerScope }) {
  const goal = goalsOf(learner);

  return prisma.lesson.findMany({
    select: { id: true },
    where: {
      OR: [
        { homeChapter: { homeCourse: { goals: { some: goal } } } },
        { openingGoals: { some: goal } },
        { planItems: { some: { plan: { goal } } } },
      ],
      id: { in: ids },
    },
  });
}

/** One written for a mistake made here teaches a skill that has the mistake's own id, or its skill. */
async function findMistakeLessonIds({ ids, learner }: { ids: string[]; learner: LearnerScope }) {
  const taught = await prisma.lessonSkill.findMany({
    select: { lessonId: true, skillId: true },
    where: { lessonId: { in: ids }, skill: { ownerId: learner.userId } },
  });

  const skillIds = taught.map(({ skillId }) => skillId);

  const mistakes =
    skillIds.length === 0
      ? []
      : await prisma.mistake.findMany({
          select: { id: true, skillId: true },
          where: {
            ...visibleMistakeWhere,
            ...mistakesOf(learner),
            AND: [
              ...(mistakesOf(learner).AND ?? []),
              { OR: [{ id: { in: skillIds } }, { skillId: { in: skillIds } }] },
            ],
          },
        });

  const missed = new Set(mistakes.flatMap(({ id, skillId }) => [id, skillId]));
  return taught.flatMap(({ lessonId, skillId }) => (missed.has(skillId) ? [lessonId] : []));
}

/** The practice after a plan's first stop stays off the plan, so it's known by the stop it follows. */
async function findPracticeIds({ ids, learner }: { ids: string[]; learner: LearnerScope }) {
  const practices = await prisma.lesson.findMany({
    select: { id: true, identityKey: true },
    where: { id: { in: ids }, identityKey: { endsWith: PRACTICE_KEY_END } },
  });

  const followed = await Promise.all(
    practices.map(({ identityKey }) =>
      prisma.planItem.count({
        where: {
          lesson: { identityKey: identityKey.slice(0, -PRACTICE_KEY_END.length) },
          plan: { goal: goalsOf(learner) },
        },
      }),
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
  const select = { id: true } as const;
  const course = { goals: { some: goalsOf(learner) } };

  switch (kind) {
    case "chapter": {
      const rows = await prisma.chapter.findMany({ select, where: { homeCourse: course, id } });
      return new Set(rows.map((row) => row.id));
    }
    case "course": {
      const rows = await prisma.course.findMany({ select, where: { ...course, id } });
      return new Set(rows.map((row) => row.id));
    }
    case "lesson":
      return new Set(await findLessonIds({ ids, learner }));
    case "source": {
      const { organizationId, userId } = learner;

      const rows = await prisma.learnerSource.findMany({
        select: { sourceId: true },
        where: { ...givenTo(organizationId), sourceId: id, userId },
      });

      return new Set(rows.map((row) => row.sourceId));
    }
    default:
      return kind satisfies never;
  }
}
