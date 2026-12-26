import { type Client, escapeIdentifier } from "pg";
import {
  CATALOG_ORGANIZATIONS,
  CATALOG_ROWS,
  type ContentTable,
  NOT_SEEDED,
  PUBLIC_ROWS,
  getPublicItems,
} from "./metadata";
import { runInOrder } from "./rows";

function selectOwned(table: ContentTable): string {
  return `SELECT id FROM sync_owned WHERE table_name = '${table}'`;
}

const IDENTITY = "ARRAY[jsonb_build_array(language, identity_key)]";
const ONLY_ID = "ARRAY[]::jsonb[]";

/** Everything that shows a picture or plays a recording, and the row it stays or goes with. */
const MEDIA_USES = [
  { id: "id", owner: "library_steps", table: "library_steps" },
  { id: "step_id", owner: "library_steps", table: "library_step_option_pictures" },
  { id: "id", owner: "items", table: "items" },
  { id: "id", owner: "item_sets", table: "item_sets" },
] as const;

const STAYING_MEDIA = MEDIA_USES.map(
  ({ id, owner, table }) =>
    `SELECT media_asset_id FROM ${table}
      WHERE media_asset_id IS NOT NULL AND ${id} NOT IN (${selectOwned(owner)})`,
).join(" UNION ALL ");

/**
 * The local rows the sync may change, each after the ones its condition reads. `keys`, best
 * first, find the source's copy of a row that has another id there.
 */
export const OWNED_ROWS = [
  {
    keys: ONLY_ID,
    table: "courses",
    where: `organization_id IN (${CATALOG_ORGANIZATIONS})
            AND user_id IS NULL AND visibility = 'public' AND ${NOT_SEEDED}`,
  },
  { keys: IDENTITY, table: "library_chapters", where: CATALOG_ROWS },
  { keys: IDENTITY, table: "library_lessons", where: CATALOG_ROWS },
  { keys: IDENTITY, table: "skills", where: CATALOG_ROWS },
  {
    keys: `ARRAY[
             jsonb_build_array(COALESCE(origin_id, id)),
             (SELECT jsonb_build_array(lesson.language, lesson.identity_key, library_steps.position)
                FROM library_lessons lesson WHERE lesson.id = library_steps.lesson_id)]`,
    table: "library_steps",
    where: `lesson_id IN (${selectOwned("library_lessons")})`,
  },
  {
    keys: ONLY_ID,
    table: "items",
    where: `skill_id IN (${selectOwned("skills")}) AND ${getPublicItems({ media: PUBLIC_ROWS })}`,
  },
  {
    keys: ONLY_ID,
    table: "item_sets",
    where: `id NOT IN (SELECT set_id FROM items
                        WHERE set_id IS NOT NULL AND id NOT IN (${selectOwned("items")}))`,
  },
  {
    keys: "ARRAY[jsonb_build_array(reuse_key)]",
    table: "media_assets",
    where: `${CATALOG_ROWS} AND id NOT IN (${STAYING_MEDIA})`,
  },
] as const satisfies readonly { keys: string; table: ContentTable; where: string }[];

/**
 * Run it before anything else changes: learners' own courses, private or seeded content, the rows
 * under them and the pictures they show are never listed, so the sync leaves them as they are.
 */
export async function claimOwnedRows(destination: Client): Promise<void> {
  await destination.query(
    `CREATE TEMP TABLE sync_owned (
       table_name text NOT NULL,
       id uuid NOT NULL,
       keys jsonb[] NOT NULL,
       PRIMARY KEY (table_name, id)
     ) ON COMMIT DROP`,
  );

  await runInOrder(
    OWNED_ROWS.map(
      ({ keys, table, where }) =>
        () =>
          destination.query(
            `INSERT INTO sync_owned SELECT '${table}', id, ${keys} FROM ${table} WHERE ${where}`,
          ),
    ),
  );
}

/** The copy adds these again. A private or seeded row's own links aren't under an owned row. */
const OWNED_LINKS = [
  ["course_categories", "course_id", "courses"],
  ["course_chapters", "course_id", "courses"],
  ["chapter_skills", "chapter_id", "library_chapters"],
  ["chapter_lessons", "chapter_id", "library_chapters"],
  ["conversation_scenarios", "chapter_id", "library_chapters"],
  ["lesson_skills", "lesson_id", "library_lessons"],
  ["lesson_words", "lesson_id", "library_lessons"],
  ["lesson_sentences", "lesson_id", "library_lessons"],
  ["skill_prerequisites", "skill_id", "skills"],
  ["library_step_option_pictures", "step_id", "library_steps"],
  ["answer_explanations", "step_id", "library_steps"],
  ["answer_explanations", "item_id", "items"],
] as const satisfies readonly (readonly [ContentTable, string, ContentTable])[];

/** Values only one row may have, which the source can have moved from one row to another. */
const FREED_VALUES = [
  ["courses", "instrument = NULL"],
  ["library_chapters", "identity_key = id::text, home_course_id = NULL"],
  ["library_lessons", "identity_key = id::text, home_chapter_id = NULL"],
  ["library_steps", "position = -1 - position"],
  ["media_assets", "reuse_key = id::text"],
  ["skills", "identity_key = id::text"],
] as const satisfies readonly (readonly [ContentTable, string])[];

export async function clearOwnedRows(destination: Client): Promise<void> {
  await runInOrder([
    ...OWNED_LINKS.map(
      ([table, column, parent]) =>
        () =>
          destination.query(
            `DELETE FROM ${escapeIdentifier(table)} WHERE ${column} IN (${selectOwned(parent)})`,
          ),
    ),
    ...FREED_VALUES.map(
      ([table, values]) =>
        () =>
          destination.query(`UPDATE ${table} SET ${values} WHERE id IN (${selectOwned(table)})`),
    ),
  ]);
}
