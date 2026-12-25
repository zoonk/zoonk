import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { markReadingPlansChanged } from "../../../learner/_utils/mark-learner-changed";
import { forgetCopiedWords } from "./forget-copied-words";

/** A course only a company's team may study. */
export const TEAM_COURSE = { userId: null, visibility: "private" } as const;

/** What only one company's team may open, by the columns every kind of content shares. */
export function ownedByTeam(organizationId: string) {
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
  const userId = { in: [...userIds] };

  const lessons = await tx.lesson.findMany({
    select: { id: true },
    where: {
      ownerId: userId,
      skills: {
        some: { OR: [{ skillId: { in: mistakeIds } }, { skill: ownedByTeam(organizationId) }] },
      },
    },
  });

  const written = lessons.map((lesson) => lesson.id);

  // oxlint-disable-next-line zoonk/visible-mistakes -- A hidden one holds the team's words too.
  const next = await tx.mistake.findMany({
    select: { id: true },
    where: {
      OR: [{ skillId: { in: mistakeIds } }, { step: { lessonId: { in: written } } }],
      id: { notIn: mistakeIds },
      userId,
    },
  });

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
  const userId = { in: [...userIds] };
  const item = { organizationId, teamOnly: true };
  const own = ownedByTeam(organizationId);

  // oxlint-disable-next-line zoonk/visible-mistakes -- One still hidden, such as a mock's, holds the team's words too.
  const missed = await tx.mistake.findMany({
    select: { id: true },
    where: {
      OR: [
        { item },
        { skill: own },
        { step: { lesson: own } },
        { conversation: { goalId: { in: goalIds } } },
      ],
      userId,
    },
  });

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

  const threads = {
    OR: [
      { item },
      { libraryLesson: own },
      { chapter: own },
      { libraryLessonId: { in: lessonIds } },
      { goalId: { in: goalIds } },
    ],
    userId,
  };

  await forgetCopiedWords(tx, {
    goalIds,
    lessonIds,
    mistakeIds,
    organizationId,
    questions: { OR: [{ thread: threads }, { goalId: { in: goalIds }, thread: { userId } }] },
    userIds,
  });

  await tx.lessonQuestionThread.deleteMany({ where: threads });
  await tx.mistake.deleteMany({ where: { id: { in: mistakeIds } } });
  await tx.lesson.deleteMany({ where: { id: { in: lessonIds } } });
  await tx.skill.deleteMany({ where: { id: { in: mistakeIds }, ownerId: userId } });
}

/**
 * Takes a company's private plans from people who just left its team, and the team's words from
 * their history: a title alone tells what the team learns. Their time, scores and skills stay
 * theirs. Call it in the transaction that ends the membership, after it.
 */
export async function endTeamStudy(tx: TransactionClient, leaving: Leaving): Promise<void> {
  const { organizationId, userIds } = leaving;

  const goals = await tx.goal.findMany({
    select: { id: true },
    where: { organizationId, primaryCourse: TEAM_COURSE, userId: { in: [...userIds] } },
  });

  const goalIds = goals.map((goal) => goal.id);

  await forgetTeamWords(tx, { ...leaving, goalIds });
  await tx.goal.deleteMany({ where: { id: { in: goalIds } } });
}
