import "server-only";
import { type TransactionClient, db, sql } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { findActiveGoalId } from "../goals/_utils/goal-view";
import { chapterWrittenByCompany } from "../library/lessons/company-written";
import { type FinishedChapter } from "../sessions/completion-contract";
import { chapterLessonStats } from "./_utils/chapter-lesson-stats";
import { drawableChapter } from "./_utils/drawable-chapter";
import { planChapters } from "./_utils/plan-chapters";

type FinishedChapterRow = FinishedChapter & { owesMap: boolean };

/**
 * Pass the write's transaction and the plan items it just marked done or tested out: returns the
 * chapters that write finished which a map can draw, and owes the map of each whose lessons are all written
 * or set aside and that has no map ready, unless its company wrote them all: then only a learner's
 * tap draws one. The follow-up checks the owner's liveness outside the
 * completion transaction and joins an active run for free, just as a tap does.
 */
export async function settleFinishedChapters(
  tx: TransactionClient,
  { planItemIds, userId }: { planItemIds: readonly string[]; userId: string },
): Promise<FinishedChapter[]> {
  if (planItemIds.length === 0) {
    return [];
  }

  const touched = [...planItemIds];

  const goals = sql`g.id IN (
    SELECT p.goal_id FROM plan_items i JOIN plans p ON p.id = i.plan_id
    WHERE i.id = ANY(${sql.param(touched)}::uuid[])
  )`;

  const rows = (
    await tx.execute<FinishedChapterRow>(sql`
    SELECT
      pc.chapter_id AS "chapterId",
      pc.goal_id AS "goalId",
      c.title,
      stats.written AND stats.to_write = 0 AND NOT EXISTS (
        SELECT 1 FROM chapter_mind_maps mm
        WHERE mm.chapter_id = pc.chapter_id
          AND (mm.status = 'completed' OR mm.redraw_owed_at IS NOT NULL)
      ) AND NOT ${chapterWrittenByCompany(sql`pc.chapter_id`)} AS "owesMap"
    FROM (${planChapters(goals)}) pc
    JOIN goals g ON g.id = pc.goal_id
    JOIN library_chapters c ON c.id = pc.chapter_id
      AND (c.visibility = 'public' OR c.owner_id = g.user_id)
    CROSS JOIN LATERAL (${chapterLessonStats(sql`pc.chapter_id`)}) stats
    WHERE pc.finished AND pc.item_ids && ${sql.param(touched)}::uuid[]
      AND ${drawableChapter}
    ORDER BY pc.goal_id, pc.plan_position`)
  ).rows;

  await oweFollowUps({
    db: tx,
    followUps: rows.flatMap(({ chapterId, goalId, owesMap }) =>
      owesMap ? [{ input: { chapterId, goalId }, kind: "makeChapterMindMap" as const }] : [],
    ),
    userId,
  });

  return rows.map(({ chapterId, goalId, title }) => ({ chapterId, goalId, title }));
}

/** For a completion's learning event, so its retries report the same finish. */
export function toFinishedChapterIds(chapter: FinishedChapter | null): Record<string, string> {
  return chapter ? { finishedChapterId: chapter.chapterId, finishedGoalId: chapter.goalId } : {};
}

/** Settle every chapter a lesson finished and report the one in the goal being studied. */
export async function finishLessonChapters(
  tx: TransactionClient,
  {
    goalId,
    planItemIds,
    userId,
  }: { goalId: string | null; planItemIds: readonly string[]; userId: string },
): Promise<FinishedChapter | null> {
  const finished = await settleFinishedChapters(tx, { planItemIds, userId });

  if (finished.length === 0) {
    return null;
  }

  const studied = goalId ?? (await findActiveGoalId(userId, undefined, tx));
  return finished.find((candidate) => candidate.goalId === studied) ?? null;
}

/** Reads the finish a learning event recorded, with the chapter's title as it is now. */
export async function readFinishedChapter(contentIds: unknown): Promise<FinishedChapter | null> {
  const content = isJsonObject(contentIds) ? contentIds : {};
  const { finishedChapterId: chapterId, finishedGoalId: goalId } = content;

  if (typeof chapterId !== "string" || typeof goalId !== "string") {
    return null;
  }

  const chapter = await db.query.chapters.findFirst({
    columns: { title: true },
    where: { id: chapterId },
  });

  return chapter ? { chapterId, goalId, title: chapter.title } : null;
}
