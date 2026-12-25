import { logInfo } from "@zoonk/utils/logger";
import { type Client } from "pg";
import { type ContentTable, SEEDED_ROWS } from "./metadata";
import { type DatabaseRow, type TableRows, getRowKey, mapColumn, readRows } from "./rows";
import { type SourceCatalog } from "./source";

const KEYED_TABLES = [
  "courses",
  "library_chapters",
  "library_lessons",
  "skills",
  "media_assets",
  "item_sets",
] as const;

type KeyedTable = (typeof KEYED_TABLES)[number];

/** A redrawn picture keeps its id and takes another reuse key, so either one finds it. */
const KEYS: Record<KeyedTable, readonly (readonly string[])[]> = {
  courses: [["organization_id", "slug"]],
  item_sets: [["id"]],
  library_chapters: [["language", "identity_key"]],
  library_lessons: [["language", "identity_key"]],
  media_assets: [["id"], ["reuse_key"]],
  skills: [["language", "identity_key"]],
};

/** The local row's id by its key. */
type KeptKeys = Record<KeyedTable, ReadonlyMap<string, string | null>>;

/** Parents first, so a row left out takes the rows that need it along. */
const REQUIRED_PARENTS = [
  ["course_categories", "course_id", "courses"],
  ["course_chapters", "course_id", "courses"],
  ["course_chapters", "chapter_id", "library_chapters"],
  ["skill_prerequisites", "skill_id", "skills"],
  ["skill_prerequisites", "prerequisite_id", "skills"],
  ["items", "skill_id", "skills"],
  ["chapter_skills", "chapter_id", "library_chapters"],
  ["chapter_skills", "skill_id", "skills"],
  ["conversation_scenarios", "chapter_id", "library_chapters"],
  ["chapter_lessons", "chapter_id", "library_chapters"],
  ["chapter_lessons", "lesson_id", "library_lessons"],
  ["lesson_skills", "lesson_id", "library_lessons"],
  ["lesson_skills", "skill_id", "skills"],
  ["lesson_words", "lesson_id", "library_lessons"],
  ["lesson_sentences", "lesson_id", "library_lessons"],
  ["library_steps", "lesson_id", "library_lessons"],
  ["library_step_option_pictures", "step_id", "library_steps"],
  ["answer_explanations", "step_id", "library_steps"],
  ["answer_explanations", "item_id", "items"],
] as const satisfies readonly (readonly [ContentTable, string, ContentTable])[];

type LeftOut = Partial<Record<ContentTable, ReadonlySet<string>>>;

async function readKeys({
  destination,
  query,
  table,
}: {
  destination: Client;
  query: string;
  table: KeyedTable;
}): Promise<KeptKeys[KeyedTable]> {
  const keys = KEYS[table];

  const data = await readRows({
    client: destination,
    query: `SELECT ${[...new Set(["id", ...keys.flat()])].join(", ")} FROM ${table} WHERE ${query}`,
  });

  return new Map(
    data.rows.flatMap((row) => keys.map((key) => [getRowKey(row, key), row.id ?? null] as const)),
  );
}

function getKeptId({ keys, row, table }: { keys: KeptKeys; row: DatabaseRow; table: KeyedTable }) {
  const kept = KEYS[table].map((key) => keys[table].get(getRowKey(row, key)));
  return kept.find((id) => id) ?? null;
}

function readStayingKeys({ destination, table }: { destination: Client; table: KeyedTable }) {
  return readKeys({
    destination,
    query: `id NOT IN (SELECT id FROM sync_removed WHERE table_name = '${table}')`,
    table,
  });
}

/** Run it after `markRemovedContent`. */
export async function readKeptKeys({ destination }: { destination: Client }): Promise<KeptKeys> {
  // One connection runs one query at a time.
  const courses = await readKeys({ destination, query: SEEDED_ROWS, table: "courses" });

  const chapters = await readStayingKeys({ destination, table: "library_chapters" });
  const lessons = await readStayingKeys({ destination, table: "library_lessons" });
  const skills = await readStayingKeys({ destination, table: "skills" });
  const media = await readStayingKeys({ destination, table: "media_assets" });
  const itemSets = await readStayingKeys({ destination, table: "item_sets" });

  return {
    courses,
    item_sets: itemSets,
    library_chapters: chapters,
    library_lessons: lessons,
    media_assets: media,
    skills,
  };
}

function withoutRows({
  data,
  drop,
}: {
  data: TableRows;
  drop: (row: TableRows["rows"][number]) => boolean;
}) {
  const kept = data.rows.filter((row) => !drop(row));
  return { data: { ...data, rows: kept }, left: data.rows.filter((row) => drop(row)) };
}

function addLeftOut({
  leftOut,
  rows,
  table,
}: {
  leftOut: LeftOut;
  rows: TableRows["rows"];
  table: ContentTable;
}): LeftOut {
  const ids = rows.flatMap((row) => (row.id ? [row.id] : []));
  return { ...leftOut, [table]: new Set([...(leftOut[table] ?? []), ...ids]) };
}

function leaveOutKeptKeys({ catalog, keys }: { catalog: SourceCatalog; keys: KeptKeys }) {
  const none: LeftOut = {};

  return KEYED_TABLES.reduce(
    (current, table) => {
      const { data, left } = withoutRows({
        data: current.catalog[table],
        drop: (row) => getKeptId({ keys, row, table }) !== null,
      });

      return {
        catalog: { ...current.catalog, [table]: data },
        leftOut: addLeftOut({ leftOut: current.leftOut, rows: left, table }),
      };
    },
    { catalog, leftOut: none },
  );
}

function leaveOutOrphans({ catalog, leftOut }: { catalog: SourceCatalog; leftOut: LeftOut }) {
  return REQUIRED_PARENTS.reduce(
    (current, [table, column, parent]) => {
      const parents = current.leftOut[parent] ?? new Set<string>();

      const { data, left } = withoutRows({
        data: current.catalog[table],
        drop: (row) => parents.has(row[column] ?? ""),
      });

      return {
        catalog: { ...current.catalog, [table]: data },
        leftOut: addLeftOut({ leftOut: current.leftOut, rows: left, table }),
      };
    },
    { catalog, leftOut },
  );
}

/** A picture left out is already here under its own id, so what shows it points at that one. */
function pointAtKeptMedia({
  catalog,
  keys,
  media,
}: {
  catalog: SourceCatalog;
  keys: KeptKeys;
  media: TableRows;
}): SourceCatalog {
  const localIds = new Map(
    media.rows.map((row) => [row.id, getKeptId({ keys, row, table: "media_assets" })]),
  );

  const withLocalMedia = (data: TableRows) =>
    mapColumn({ column: "media_asset_id", data, map: (id) => localIds.get(id) ?? id });

  return {
    ...catalog,
    item_sets: withLocalMedia(catalog.item_sets),
    items: withLocalMedia(catalog.items),
    library_step_option_pictures: withLocalMedia(catalog.library_step_option_pictures),
    library_steps: withLocalMedia(catalog.library_steps),
  };
}

export function withoutKeptKeys({
  catalog,
  keys,
}: {
  catalog: SourceCatalog;
  keys: KeptKeys;
}): SourceCatalog {
  const result = leaveOutOrphans(leaveOutKeptKeys({ catalog, keys }));

  const skills = mapColumn({
    column: "merged_into_id",
    data: result.catalog.skills,
    map: (id) => (result.leftOut.skills?.has(id) ? null : id),
  });

  const counts = Object.entries(result.leftOut)
    .filter(([, ids]) => ids.size > 0)
    .map(([table, ids]) => `${ids.size} ${table}`);

  if (counts.length > 0) {
    logInfo(`Left out source rows that share a key with local content: ${counts.join(", ")}`);
  }

  return pointAtKeptMedia({
    catalog: { ...result.catalog, skills },
    keys,
    media: catalog.media_assets,
  });
}
