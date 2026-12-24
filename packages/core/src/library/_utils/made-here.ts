import "server-only";
import { type Filter, and, countRows, likePattern, or, prisma } from "@zoonk/db";
import { type LearnerScope, goalsOf } from "../../learner/_utils/learner-scope";
import { mistakesOf, visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { givenTo } from "../sources/own-sources";

/** What the identity key of the practice after a first stop adds to the stop's own. */
export const PRACTICE_KEY_END = ":practice";

export type ContentKind = "chapter" | "course" | "lesson" | "source";

/** A lesson written for a goal here is on its plan, opened it, or is in the course it follows. */
async function findGoalLessons({ ids, learner }: { ids: string[]; learner: LearnerScope }) {
  const goal = goalsOf(learner);

  return prisma.orm.public.Lesson.where((row) =>
    and(
      or(
        row.homeChapter.some((homeChapter) =>
          homeChapter.homeCourse.some((homeCourse) => homeCourse.goals.some(goal)),
        ),
        row.openingGoals.some(goal),
        row.planItems.some((planItem) => planItem.plan.some((plan) => plan.goal.some(goal))),
      ),
      row.id.in(ids),
    ),
  )
    .select("id")
    .all();
}

/** One written for a mistake made here teaches a skill that has the mistake's own id, or its skill. */
async function findMistakeLessonIds({ ids, learner }: { ids: string[]; learner: LearnerScope }) {
  const taught = await prisma.orm.public.LessonSkill.where((row) =>
    and(
      row.lessonId.in(ids),
      row.skill.some((skill) => skill.ownerId.eq(learner.userId)),
    ),
  )
    .select("lessonId", "skillId")
    .all();

  const skillIds = taught.map(({ skillId }) => skillId);

  const mistakes =
    skillIds.length === 0
      ? []
      : await prisma.orm.public.Mistake.where(visibleMistakeWhere)
          .where(mistakesOf(learner))
          .where((mistake) => or(mistake.id.in(skillIds), mistake.skillId.in(skillIds)))
          .select("id", "skillId")
          .all();

  const missed = new Set(mistakes.flatMap(({ id, skillId }) => [id, skillId]));
  return taught.flatMap(({ lessonId, skillId }) => (missed.has(skillId) ? [lessonId] : []));
}

/** The practice after a plan's first stop stays off the plan, so it's known by the stop it follows. */
async function findPracticeIds({ ids, learner }: { ids: string[]; learner: LearnerScope }) {
  const practices = await prisma.orm.public.Lesson.where((row) =>
    and(row.id.in(ids), row.identityKey.like(likePattern.endsWith(PRACTICE_KEY_END))),
  )
    .select("id", "identityKey")
    .all();

  const followed = await Promise.all(
    practices.map(({ identityKey }) =>
      countRows(
        prisma.orm.public.PlanItem.where((row) =>
          and(
            row.lesson.some((lesson) =>
              lesson.identityKey.eq(identityKey.slice(0, -PRACTICE_KEY_END.length)),
            ),
            row.plan.some((plan) => plan.goal.some(goalsOf(learner))),
          ),
        ),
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

  const followed: Filter<"Course"> = (course) => course.goals.some(goalsOf(learner));

  switch (kind) {
    case "chapter": {
      const rows = await prisma.orm.public.Chapter.where((chapter) =>
        and(chapter.homeCourse.some(followed), chapter.id.in(ids)),
      )
        .select("id")
        .all();

      return new Set(rows.map((row) => row.id));
    }
    case "course": {
      const rows = await prisma.orm.public.Course.where(followed)
        .where((course) => course.id.in(ids))
        .select("id")
        .all();

      return new Set(rows.map((row) => row.id));
    }
    case "lesson":
      return new Set(await findLessonIds({ ids, learner }));
    case "source": {
      const { organizationId, userId } = learner;

      const rows = await prisma.orm.public.LearnerSource.where(givenTo(organizationId))
        .where((row) => and(row.sourceId.in(ids), row.userId.eq(userId)))
        .select("sourceId")
        .all();

      return new Set(rows.map((row) => row.sourceId));
    }
    default:
      return kind satisfies never;
  }
}
