import "server-only";
import { type Goal, queryRows, sql } from "@zoonk/db";
import { GenerationStatus } from "@zoonk/db/enums";
import { readStringArray } from "@zoonk/utils/json";
import { chapterLessonStats } from "./chapter-lesson-stats";
import { drawableChapter } from "./drawable-chapter";
import { resolveChapterRun } from "./drawing-run";
import { type MindMapRow } from "./mind-map-view";
import { mindMapScopeChapters } from "./scope-chapters";

const nullable = <const Codec extends string>(codecId: Codec) =>
  ({ codecId, nullable: true }) as const;

const CHAPTER_ROW = {
  canHaveMap: "pg/bool@1",
  chapterId: "pg/text@1",
  claimed: "pg/bool@1",
  launchPending: nullable("pg/bool@1"),
  lessonIds: "pg/jsonb@1",
  lessonsToWrite: "pg/int4@1",
  mapImageHeight: nullable("pg/int4@1"),
  mapImageUrl: nullable("pg/text@1"),
  mapImageWidth: nullable("pg/int4@1"),
  mapOwed: "pg/bool@1",
  mapRedrawOwedAt: nullable("pg/timestamp-date@1"),
  mapRunId: nullable("pg/text@1"),
  mapStatus: nullable("pg/text@1"),
  mapStructure: nullable("pg/jsonb@1"),
  mapThumbnailUrl: nullable("pg/text@1"),
  mapUpdatedAt: nullable("pg/timestamp-date@1"),
  /** Explicit chapter items precede chapters inferred from lesson membership. */
  position: "pg/int4@1",
  title: "pg/text@1",
} as const;

type MindMapChapterRow = Awaited<ReturnType<typeof readChapterRows>>[number];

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
  const status = Object.values(GenerationStatus).find((value) => value === chapter.mapStatus);

  if (!status || !chapter.mapUpdatedAt) {
    return null;
  }

  return {
    imageHeight: chapter.mapImageHeight,
    imageUrl: chapter.mapImageUrl,
    imageWidth: chapter.mapImageWidth,
    redrawOwedAt: chapter.mapRedrawOwedAt,
    runId: chapter.mapRunId,
    status,
    structure: chapter.mapStructure,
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
  const only = chapterIds ? sql`WHERE m."chapterId" = ANY(${[...chapterIds]}::uuid[])` : sql``;

  return queryRows(
    sql`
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
        to_jsonb(stats.lesson_ids) AS "lessonIds",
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
    ORDER BY m.position`,
    CHAPTER_ROW,
  );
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
        lessonIds: readStringArray(chapter.lessonIds),
        lessonsToWrite: chapter.lessonsToWrite,
        owed: chapter.mapOwed,
        position: chapter.position,
        row: row && owner ? { ...row, ...owner } : row,
        title: chapter.title,
      };
    }),
  );
}
