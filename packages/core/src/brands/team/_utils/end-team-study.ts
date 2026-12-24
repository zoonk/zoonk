import "server-only";
import { type Filter, type TransactionClient, and, or } from "@zoonk/db";
import { markReadingPlansChanged } from "../../../learner/_utils/mark-learner-changed";
import { forgetCopiedWords } from "./forget-copied-words";

/** A course only a company's team may study. */
export const TEAM_COURSE = { userId: null, visibility: "private" } as const;

function ownedByTeam(organizationId: string) {
  return { organizationId, ownerId: null, visibility: "private" } as const;
}

type Leaving = { organizationId: string; userIds: readonly string[] };

type Followed = { lessonIds: string[]; mistakeIds: string[] };

/**
 * A lesson written for one person from what the team taught them is theirs alone: one that goes
 * deeper teaches the team's skill, and one about a mistake has a skill with the mistake's id. A
 * mistake made in either can have one too, so this goes on to the last.
 */
async function followMistakes(
  tx: TransactionClient,
  { lessonIds, mistakeIds, organizationId, userIds }: Followed & Leaving,
): Promise<Followed> {
  const lessons = await tx.orm.public.Lesson.where((row) =>
    and(
      row.ownerId.in(userIds),
      row.skills.some((skill) =>
        or(skill.skillId.in(mistakeIds), skill.skill.some(ownedByTeam(organizationId))),
      ),
    ),
  )
    .select("id")
    .all();

  const written = lessons.map((lesson) => lesson.id);

  // oxlint-disable-next-line zoonk/visible-mistakes -- A hidden one holds the team's words too.
  const next = await tx.orm.public.Mistake.where((row) =>
    and(
      or(
        row.skillId.in(mistakeIds),
        row.step.some((step) => step.lessonId.in(written)),
      ),
      row.id.notIn(mistakeIds),
      row.userId.in(userIds),
    ),
  )
    .select("id")
    .all();

  const found = { lessonIds: [...new Set([...lessonIds, ...written])], mistakeIds };

  return next.length === 0
    ? found
    : followMistakes(tx, {
        ...found,
        mistakeIds: [...mistakeIds, ...next.map((mistake) => mistake.id)],
        organizationId,
        userIds,
      });
}

/**
 * A person's own history copies the question they missed, the lesson's title and what they asked
 * about its screens, so it reads the same after an edit. Those copies are still the team's words.
 */
async function forgetTeamWords(
  tx: TransactionClient,
  { goalIds, organizationId, userIds }: Leaving & { goalIds: string[] },
): Promise<void> {
  const item = { organizationId, teamOnly: true };
  const own = ownedByTeam(organizationId);

  // oxlint-disable-next-line zoonk/visible-mistakes -- One still hidden, such as a mock's, holds the team's words too.
  const missed = await tx.orm.public.Mistake.where((row) =>
    and(
      or(
        row.item.some(item),
        row.skill.some(own),
        row.step.some((step) => step.lesson.some(own)),
      ),
      row.userId.in(userIds),
    ),
  )
    .select("id")
    .all();

  const { lessonIds, mistakeIds } = await followMistakes(tx, {
    lessonIds: [],
    mistakeIds: missed.map((mistake) => mistake.id),
    organizationId,
    userIds,
  });

  // A lesson of their own can be in a plan of their own, whatever it was written from.
  if (lessonIds.length > 0) {
    await markReadingPlansChanged(tx, { lessonIds, skillIds: mistakeIds });
  }

  const isTeamThread: Filter<"LessonQuestionThread"> = (thread) =>
    and(
      or(
        thread.item.some(item),
        thread.libraryLesson.some(own),
        thread.chapter.some(own),
        thread.libraryLessonId.in(lessonIds),
        thread.goalId.in(goalIds),
      ),
      thread.userId.in(userIds),
    );

  await forgetCopiedWords(tx, {
    goalIds,
    lessonIds,
    mistakeIds,
    organizationId,
    questions: (question) =>
      or(
        question.thread.some(isTeamThread),
        and(
          question.goalId.in(goalIds),
          question.thread.some((thread) => thread.userId.in(userIds)),
        ),
      ),
    userIds,
  });

  await tx.orm.public.LessonQuestionThread.where(isTeamThread).deleteAndCount();
  await tx.orm.public.Mistake.where((row) => row.id.in(mistakeIds)).deleteAndCount();
  await tx.orm.public.Lesson.where((row) => row.id.in(lessonIds)).deleteAndCount();

  await tx.orm.public.Skill.where((row) =>
    and(row.id.in(mistakeIds), row.ownerId.in(userIds)),
  ).deleteAndCount();
}

/**
 * Takes a company's private plans from people who just left its team, and the team's words from
 * their history: a title alone tells what the team learns. Their time, scores and skills stay
 * theirs. Call it in the transaction that ends the membership, after it.
 */
export async function endTeamStudy(tx: TransactionClient, leaving: Leaving): Promise<void> {
  const { organizationId, userIds } = leaving;

  const goals = await tx.orm.public.Goal.where((row) =>
    and(
      row.organizationId.eq(organizationId),
      row.primaryCourse.some(TEAM_COURSE),
      row.userId.in([...userIds]),
    ),
  )
    .select("id")
    .all();

  const goalIds = goals.map((goal) => goal.id);

  await forgetTeamWords(tx, { ...leaving, goalIds });
  await tx.orm.public.Goal.where((row) => row.id.in(goalIds)).deleteAndCount();
}
