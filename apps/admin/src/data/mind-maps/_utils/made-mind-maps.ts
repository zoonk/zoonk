import "server-only";
import { EXAMPLE_MIND_MAP_VERSION } from "@zoonk/core/mind-maps/example-mind-map";
import { type SQL, db, sql } from "@zoonk/db";

type MadeMindMapRow = {
  /** The chapter it was drawn for; a map someone asked for by topic or from their material has none. */
  chapterId: string | null;
  height: number | null;
  id: string;
  imageUrl: string;
  language: string;
  madeAt: Date;
  /** Null once the account is gone. */
  makerId: string | null;
  /** Its public page, while there's one to open. */
  slug: string | null;
  thumbnailUrl: string | null;
  title: string;
  width: number | null;
};

/**
 * Every map with a picture that a person had drawn: the ones they asked for and their chapters'.
 * Our marketing examples are nobody's. A map copied from a chapter's is listed only once the
 * chapter's own picture is another one.
 */
const MADE_MAPS = sql`(
  SELECT id, COALESCE(chapter_id, id) AS target_id, chapter_id, title, language,
    CASE WHEN status = 'completed' THEN slug END AS slug, created_at,
    image_url, thumbnail_url, image_width, image_height
  FROM mind_maps
  WHERE image_url IS NOT NULL
    AND prompt_version IS DISTINCT FROM ${EXAMPLE_MIND_MAP_VERSION}
    AND NOT EXISTS (
      SELECT 1 FROM chapter_mind_maps original
      WHERE original.chapter_id = mind_maps.chapter_id AND original.image_url = mind_maps.image_url
    )
  UNION ALL
  SELECT map.id, chapter.id, chapter.id, chapter.title, map.language, NULL, map.created_at,
    map.image_url, map.thumbnail_url, map.image_width, map.image_height
  FROM chapter_mind_maps map
  JOIN library_chapters chapter ON chapter.id = map.chapter_id
  WHERE map.image_url IS NOT NULL
)`;

/**
 * Who had it drawn, and when, is the map's usage record: only the request that draws a map claims
 * one, and it stays when the person takes the map off their list.
 */
export async function findMadeMindMaps(rest: SQL): Promise<MadeMindMapRow[]> {
  const { rows } = await db.execute<MadeMindMapRow>(sql`
    SELECT map.id, map.chapter_id AS "chapterId", map.title, map.language, map.slug,
      map.image_url AS "imageUrl", map.thumbnail_url AS "thumbnailUrl",
      map.image_width AS width, map.image_height AS height,
      claim.user_id AS "makerId", COALESCE(claim.created_at, map.created_at) AS "madeAt"
    FROM ${MADE_MAPS} map
    LEFT JOIN LATERAL (
      SELECT user_id, created_at
      FROM usage_records
      WHERE kind = 'mind_map' AND target_id = map.target_id
      ORDER BY created_at DESC
      LIMIT 1
    ) claim ON TRUE
    ${rest}`);

  return rows;
}

export async function countMadeMindMaps(): Promise<number> {
  const { rows } = await db.execute<{ total: number }>(
    sql`SELECT COUNT(*)::int AS total FROM ${MADE_MAPS} map`,
  );

  return rows[0]?.total ?? 0;
}
