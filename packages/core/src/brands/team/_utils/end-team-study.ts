import "server-only";
import { type TransactionClient } from "@zoonk/db";

/** A course only a company's team may study. */
export const TEAM_COURSE = { userId: null, visibility: "private" } as const;

type Leaving = { organizationId: string; userIds: readonly string[] };

/**
 * A person's own history copies the question they missed, the lesson's title and what they asked
 * about its screens, so it reads the same after an edit. Those copies are still the team's words.
 */
async function forgetTeamWords(
  tx: TransactionClient,
  { organizationId, userIds }: Leaving,
): Promise<void> {
  const userId = { in: [...userIds] };
  const item = { organizationId, teamOnly: true };
  const lesson = { organizationId, ownerId: null, visibility: "private" } as const;

  await tx.mistake.deleteMany({ where: { OR: [{ item }, { step: { lesson } }], userId } });

  await tx.lessonQuestionThread.deleteMany({
    where: { OR: [{ item }, { libraryLesson: lesson }, { chapter: lesson }], userId },
  });

  await tx.$executeRaw`
    UPDATE study_session_blocks block
    SET payload = jsonb_set(block.payload, '{title}', '""')
    FROM study_sessions session, library_lessons lesson
    WHERE session.user_id = ANY(${userIds}::uuid[])
      AND session.id = block.session_id AND lesson.id = block.lesson_id
      AND lesson.organization_id = ${organizationId}::uuid AND lesson.owner_id IS NULL
      AND lesson.visibility = 'private' AND block.payload ? 'title'
  `;

  await tx.$executeRaw`
    UPDATE learning_events event
    SET title_snapshot = NULL
    FROM library_lessons lesson
    WHERE event.user_id = ANY(${userIds}::uuid[])
      AND lesson.id::text = event.content_ids->>'lessonId'
      AND lesson.organization_id = ${organizationId}::uuid AND lesson.owner_id IS NULL
      AND lesson.visibility = 'private'
  `;
}

/**
 * Takes a company's private plans from people who just left its team, and the team's words from
 * their history: a title alone tells what the team learns. Their time, scores and skills stay
 * theirs. Call it in the transaction that ends the membership, after it.
 */
export async function endTeamStudy(tx: TransactionClient, leaving: Leaving): Promise<void> {
  const { organizationId, userIds } = leaving;

  await tx.goal.deleteMany({
    where: { organizationId, primaryCourse: TEAM_COURSE, userId: { in: [...userIds] } },
  });

  await forgetTeamWords(tx, leaving);
}
