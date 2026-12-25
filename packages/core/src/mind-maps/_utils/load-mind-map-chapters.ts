import "server-only";
import { type GenerationStatus, type Goal, db, sql } from "@zoonk/db";
import { chapterLessonStats } from "./chapter-lesson-stats";
import { drawableChapter } from "./drawable-chapter";
import { resolveChapterRun } from "./drawing-run";
import { type MindMapRow } from "./mind-map-view";
import { mindMapScopeChapters } from "./scope-chapters";

type MindMapChapterRow = {
  canHaveMap: boolean;
  claimed: boolean;
  chapterId: string;
  lessonIds: string[];
  lessonsToWrite: number;
  mapImageHeight: number | null;
  mapImageUrl: string | null;
  mapImageWidth: number | null;
  launchPending: boolean;
  mapOwed: boolean;
  mapRedrawOwedAt: Date | null;
  mapRunId: string | null;
  mapStatus: GenerationStatus | null;
  mapStructure: unknown;
  mapThumbnailUrl: string | null;
  mapUpdatedAt: Date | null;
  /** Explicit chapter items precede chapters inferred from lesson membership. */
  position: number;
  title: string;
};

export type MindMapChapterFacts = {
  /** Outside a language or an instrument, with a lesson written or still to write. */
  canHaveMap: boolean;
  claimed: boolean;
  chapterId: string;
  lessonIds: string[];
  lessonsToWrite: number;
  /** The learner's finish owes this map and no run has taken it yet. */
  owed: boolean;
  /** Internal scope order; display numbering must use loadChapterNumbering. */
  position: number;
  row: MindMapRow | null;
  title: string;
};

type MindMapGoal = Pick<Goal, "createdAt" | "id" | "kind" | "timezone" | "userId">;

function toMindMapRow(chapter: MindMapChapterRow): MindMapRow | null {
  if (!chapter.mapStatus || !chapter.mapUpdatedAt) {
    return null;
  }

  return {
    imageHeight: chapter.mapImageHeight,
    imageUrl: chapter.mapImageUrl,
    imageWidth: chapter.mapImageWidth,
    redrawOwedAt: chapter.mapRedrawOwedAt,
    runId: chapter.mapRunId,
    status: chapter.mapStatus,
    structure: chapter.mapStructure ?? null,
    thumbnailUrl: chapter.mapThumbnailUrl,
    updatedAt: chapter.mapUpdatedAt,
  };
}

/** The goal's learner-visible mind map scope, in its order, with what each map row needs. */
function readChapterRows({
  chapterIds,
  goalId,
}: {
  chapterIds?: readonly string[];
  goalId: string;
}) {
  const only = chapterIds
    ? sql`WHERE m."chapterId" = ANY(${sql.param([...chapterIds])}::uuid[])`
    : sql``;

  return db
    .execute<MindMapChapterRow>(sql`
    SELECT * FROM (
      SELECT
        pc.chapter_id AS "chapterId",
        pc.position AS "position",
        c.title,
        ${drawableChapter}
          AND (stats.written OR stats.to_write > 0) AS "canHaveMap",
        EXISTS (
          SELECT 1 FROM usage_records u
          WHERE u.user_id = g.user_id AND u.kind = 'mind_map' AND u.target_id = pc.chapter_id
        ) AS "claimed",
        stats.lesson_ids AS "lessonIds",
        stats.to_write AS "lessonsToWrite",
        EXISTS (
          SELECT 1 FROM follow_ups f
          WHERE f.user_id = g.user_id AND f.kind = 'make_chapter_mind_map'
            AND f.failed_at IS NULL AND f.key = pc.chapter_id::text
        ) AS "mapOwed",
        mm.status = 'running' AND mm.run_id IS NULL AND EXISTS (
          SELECT 1 FROM follow_ups f
          WHERE f.kind = 'make_chapter_mind_map' AND f.failed_at IS NULL
            AND f.key = pc.chapter_id::text || ':launch'
        ) AS "launchPending",
        mm.run_id AS "mapRunId",
        mm.status::text AS "mapStatus",
        mm.redraw_owed_at AS "mapRedrawOwedAt",
        mm.structure AS "mapStructure",
        mm.image_url AS "mapImageUrl",
        mm.image_width AS "mapImageWidth",
        mm.image_height AS "mapImageHeight",
        mm.thumbnail_url AS "mapThumbnailUrl",
        mm.updated_at AS "mapUpdatedAt"
      FROM (${mindMapScopeChapters(goalId)}) pc
      JOIN goals g ON g.id = ${goalId}::uuid
      JOIN library_chapters c ON c.id = pc.chapter_id
        AND (c.visibility = 'public' OR c.owner_id = g.user_id)
      CROSS JOIN LATERAL (${chapterLessonStats(sql`pc.chapter_id`)}) stats
      LEFT JOIN chapter_mind_maps mm ON mm.chapter_id = pc.chapter_id
    ) m
    ${only}
    ORDER BY m.position`)
    .then(({ rows }) => rows);
}

export async function loadMindMapChapters({
  chapterIds,
  goal,
  runs = "skip",
}: {
  chapterIds?: readonly string[];
  goal: MindMapGoal;
  runs?: "skip" | "read" | "release";
}): Promise<MindMapChapterFacts[]> {
  const chapters = await readChapterRows({ chapterIds, goalId: goal.id });

  return Promise.all(
    chapters.map(async (chapter) => {
      const row = toMindMapRow(chapter);

      const owner =
        runs !== "skip" &&
        row?.status === "running" &&
        !row.redrawOwedAt &&
        !chapter.launchPending &&
        chapter.canHaveMap
          ? await resolveChapterRun(
              { chapterId: chapter.chapterId, runId: row.runId, updatedAt: row.updatedAt },
              runs === "release",
            )
          : null;

      return {
        canHaveMap: chapter.canHaveMap,
        chapterId: chapter.chapterId,
        claimed: chapter.claimed,
        lessonIds: chapter.lessonIds,
        lessonsToWrite: chapter.lessonsToWrite,
        owed: chapter.mapOwed,
        position: chapter.position,
        row: row && owner ? { ...row, ...owner } : row,
        title: chapter.title,
      };
    }),
  );
}
