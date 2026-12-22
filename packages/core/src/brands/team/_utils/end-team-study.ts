import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { lockPlanSourceWrite } from "../../../library/_utils/plan-input-write";

/** A course only a company's team may study. */
export const TEAM_COURSE = { userId: null, visibility: "private" } as const;

type Leaving = { organizationId: string; userIds: readonly string[] };

type Followed = { lessonIds: string[]; mistakeIds: string[] };

/**
 * A lesson someone asked for about a mistake is written from it, for them alone, and its skill has
 * the mistake's id. A mistake made in that lesson can have one too, so this goes on to the last.
 */
async function followMistakes(
  tx: TransactionClient,
  { lessonIds, mistakeIds, userIds }: Followed & Pick<Leaving, "userIds">,
): Promise<Followed> {
  const userId = { in: [...userIds] };

  const lessons = await tx.lesson.findMany({
    select: { id: true },
    where: { ownerId: userId, skills: { some: { skillId: { in: mistakeIds } } } },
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
        userIds,
      });
}

/**
 * A person's own history copies the question they missed, the lesson's title and what they asked
 * about its screens, so it reads the same after an edit. Those copies are still the team's words.
 * Practice and reviews name no lesson, so the plan they were done in finds them.
 */
async function forgetTeamWords(
  tx: TransactionClient,
  { goalIds, organizationId, userIds }: Leaving & { goalIds: string[] },
): Promise<void> {
  const userId = { in: [...userIds] };
  const item = { organizationId, teamOnly: true };
  const own = { organizationId, ownerId: null, visibility: "private" } as const;

  // oxlint-disable-next-line zoonk/visible-mistakes -- One still hidden, such as a mock's, holds the team's words too.
  const missed = await tx.mistake.findMany({
    select: { id: true },
    where: { OR: [{ item }, { skill: own }, { step: { lesson: own } }], userId },
  });

  const { lessonIds, mistakeIds } = await followMistakes(tx, {
    lessonIds: [],
    mistakeIds: missed.map((mistake) => mistake.id),
    userIds,
  });

  // A lesson of their own can be in a plan of their own, whatever it was written from.
  if (lessonIds.length > 0) {
    await lockPlanSourceWrite(tx, { lessonIds, skillIds: mistakeIds });
  }

  await tx.lessonQuestionThread.deleteMany({
    where: {
      OR: [
        { item },
        { libraryLesson: own },
        { chapter: own },
        { libraryLessonId: { in: lessonIds } },
      ],
      userId,
    },
  });

  await tx.mistake.deleteMany({ where: { id: { in: mistakeIds } } });
  await tx.lesson.deleteMany({ where: { id: { in: lessonIds } } });
  await tx.skill.deleteMany({ where: { id: { in: mistakeIds }, ownerId: userId } });

  await tx.studySessionBlock.updateMany({
    data: { canDo: null, payload: {} },
    where: { OR: [{ lesson: own }, { session: { goalId: { in: goalIds } } }], session: { userId } },
  });

  await tx.$executeRaw`
    UPDATE learning_events event
    SET title_snapshot = NULL
    WHERE event.user_id = ANY(${userIds}::uuid[]) AND event.title_snapshot IS NOT NULL
      AND (
        event.goal_id = ANY(${goalIds}::uuid[])
        OR EXISTS (
          SELECT 1 FROM library_lessons lesson
          WHERE lesson.id::text = event.content_ids->>'lessonId'
            AND lesson.organization_id = ${organizationId}::uuid AND lesson.owner_id IS NULL
            AND lesson.visibility = 'private'
        )
      )
  `;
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
