import "server-only";
import { type TransactionClient, db, sql } from "@zoonk/db";
import { type LessonIcon } from "../icons/lesson-icon-contract";
import { toLessonIcon } from "../icons/to-lesson-icon";

export type LessonCover = {
  description: string;
  line: string;
  picture: LessonIcon | null;
  /** What a stage that starts with it is called, where its chapter takes more than one. */
  setTitle: string | null;
  title: string;
  writing: boolean;
};

type CoverRow = Omit<LessonCover, "picture"> & {
  id: string;
  smallUrl: string | null;
  url: string | null;
};

/**
 * What a lesson shows before it's opened, by its id. One whose cover isn't written yet shows its
 * description, and the picture its newest drawing names first.
 */
export async function loadLessonCovers({
  client = db,
  lessonIds,
}: {
  client?: TransactionClient;
  lessonIds: readonly string[];
}): Promise<Map<string, LessonCover>> {
  if (lessonIds.length === 0) {
    return new Map();
  }

  const { rows } = await client.execute<CoverRow>(sql`
    SELECT l.id, l.title, l.description, l.set_title AS "setTitle",
      COALESCE(l.cover_line, l.description) AS line,
      l.content_status = 'running' AND l.content_run_id IS NOT NULL AS writing,
      COALESCE(own.url, drawn.url) AS url, COALESCE(own.small_url, drawn.small_url) AS "smallUrl"
    FROM library_lessons l
    LEFT JOIN lesson_icons own ON own.id = l.icon_id AND own.status = 'completed'
    LEFT JOIN LATERAL (
      SELECT i.url, i.small_url
      FROM lesson_drawings d
      CROSS JOIN LATERAL jsonb_each_text(d.icons) AS named(name, icon_id)
      JOIN lesson_icons i ON i.id = named.icon_id::uuid AND i.status = 'completed'
      WHERE d.lesson_id = l.id AND own.id IS NULL
      ORDER BY d.created_at DESC, NULLIF(strpos(d.program, named.name), 0) NULLS LAST, named.name
      LIMIT 1
    ) drawn ON true
    WHERE l.id = ANY(${sql.param([...new Set(lessonIds)])}::uuid[])
  `);

  return new Map(
    rows.map(({ id, smallUrl, url, ...cover }) => [
      id,
      { ...cover, picture: toLessonIcon({ smallUrl, url }) },
    ]),
  );
}
