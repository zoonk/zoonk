import { logInfo } from "@zoonk/utils/logger";
import { type Client } from "pg";
import { type ContentTable } from "./metadata";
import {
  type TableRows,
  getColumnValues,
  getRowIds,
  getUpsertClause,
  insertRows,
  mapColumn,
  runInOrder,
} from "./rows";
import { type SourceCatalog } from "./source";
import { type IdMap } from "./upsert-rows";
import {
  PRODUCT_DOCUMENT_COLUMN,
  PRODUCT_SOURCE_COLUMNS,
  upsertCourses,
  upsertProducts,
  upsertVocabulary,
} from "./upserts";

type Transform = (data: TableRows) => TableRows;
type TableCopy = readonly [ContentTable, TableRows];

type ExistingIds = {
  blueprintIds: ReadonlySet<string>;
  documentIds: ReadonlySet<string>;
  iconIds: ReadonlySet<string>;
  mediaIds: ReadonlySet<string>;
  sourceIds: ReadonlySet<string>;
};

function remap({ column, ids }: { column: string; ids: IdMap }): Transform {
  return (data) => mapColumn({ column, data, map: (id) => ids.get(id) ?? null });
}

function keepKnown({ column, known }: { column: string; known: ReadonlySet<string> }): Transform {
  return (data) => mapColumn({ column, data, map: (value) => (known.has(value) ? value : null) });
}

function applyTransforms(data: TableRows, transforms: Transform[]): TableRows {
  return transforms.reduce((current, transform) => transform(current), data);
}

/** Tables are copied one after another so every foreign key finds the row it points at. */
async function copyTables({
  destination,
  tables,
}: {
  destination: Client;
  tables: readonly TableCopy[];
}): Promise<void> {
  await runInOrder(
    tables.map(([table, data]) => async () => {
      const suffix = data.columns.includes("id")
        ? getUpsertClause({
            columns: data.columns,
            conflict: ["id"],
            keep: [],
            returning: ["id"],
            table,
          })
        : "";

      await insertRows({ data, destination, suffix, table });
      logInfo(`Copied ${data.rows.length} ${table}`);
    }),
  );
}

async function getExistingIds({
  destination,
  ids,
  table,
}: {
  destination: Client;
  ids: string[];
  table: "brand_documents" | "exam_blueprints" | "lesson_icons" | "media_assets" | "sources";
}): Promise<Set<string>> {
  const result = await destination.query<{ id: string }>(
    `SELECT id FROM ${table}
      WHERE id = ANY($1::uuid[]) AND id NOT IN (SELECT id FROM sync_owned WHERE table_name = $2)`,
    [[...new Set(ids)], table],
  );

  return new Set(result.rows.map((row) => row.id));
}

async function getExistingReferences({
  catalog,
  destination,
}: {
  catalog: SourceCatalog;
  destination: Client;
}): Promise<ExistingIds> {
  const blueprintIds = await getExistingIds({
    destination,
    ids: [
      ...getColumnValues(catalog.items, "exam_blueprint_id"),
      ...getColumnValues(catalog.item_sets, "exam_blueprint_id"),
    ],
    table: "exam_blueprints",
  });

  const documentIds = await getExistingIds({
    destination,
    ids: getColumnValues(catalog.products, PRODUCT_DOCUMENT_COLUMN),
    table: "brand_documents",
  });

  const iconIds = await getExistingIds({
    destination,
    ids: getColumnValues(catalog.library_lessons, "icon_id"),
    table: "lesson_icons",
  });

  const mediaIds = await getExistingIds({
    destination,
    ids: getColumnValues(catalog.library_steps, "media_asset_id"),
    table: "media_assets",
  });

  const sourceIds = await getExistingIds({
    destination,
    ids: [
      ...getColumnValues(catalog.items, "source_id"),
      ...getColumnValues(catalog.library_steps, "source_id"),
      ...PRODUCT_SOURCE_COLUMNS.flatMap((column) => getColumnValues(catalog.products, column)),
      ...getColumnValues(catalog.product_releases, "source_id"),
    ],
    table: "sources",
  });

  return { blueprintIds, documentIds, iconIds, mediaIds, sourceIds };
}

/**
 * A skill can be merged into another skill that comes later in the copy, so merges are linked once
 * every skill exists.
 */
async function copySkills({
  destination,
  skills,
}: {
  destination: Client;
  skills: TableRows;
}): Promise<void> {
  const unmerged = mapColumn({ column: "merged_into_id", data: skills, map: () => null });
  await copyTables({ destination, tables: [["skills", unmerged]] });

  const merges = skills.rows.filter((row) => row.merged_into_id);

  await destination.query(
    `UPDATE skills SET merged_into_id = merge.merged_into_id
       FROM unnest($1::uuid[], $2::uuid[]) AS merge(id, merged_into_id)
      WHERE skills.id = merge.id`,
    [merges.map((row) => row.id), merges.map((row) => row.merged_into_id)],
  );
}

function getCurriculumTables({
  catalog,
  courseIds,
  existing,
}: {
  catalog: SourceCatalog;
  courseIds: IdMap;
  existing: ExistingIds;
}): TableCopy[] {
  const chapterIds = new Set(getRowIds(catalog.library_chapters));
  const byCourse = remap({ column: "course_id", ids: courseIds });

  const byBlueprint = keepKnown({ column: "exam_blueprint_id", known: existing.blueprintIds });

  const items = applyTransforms(catalog.items, [
    keepKnown({ column: "source_id", known: existing.sourceIds }),
    byBlueprint,
  ]);

  const chapters = remap({ column: "home_course_id", ids: courseIds })(catalog.library_chapters);

  const lessons = applyTransforms(catalog.library_lessons, [
    keepKnown({ column: "home_chapter_id", known: chapterIds }),
    remap({ column: "go_further_course_id", ids: courseIds }),
    keepKnown({ column: "icon_id", known: existing.iconIds }),
  ]);

  return [
    ["course_categories", byCourse(catalog.course_categories)],
    ["media_assets", catalog.media_assets],
    ["skill_prerequisites", catalog.skill_prerequisites],
    ["item_sets", byBlueprint(catalog.item_sets)],
    ["items", items],
    ["library_chapters", chapters],
    ["course_chapters", byCourse(catalog.course_chapters)],
    ["chapter_skills", catalog.chapter_skills],
    ["conversation_scenarios", catalog.conversation_scenarios],
    ["library_lessons", lessons],
    ["chapter_lessons", catalog.chapter_lessons],
    ["lesson_skills", catalog.lesson_skills],
  ];
}

function getLessonContentTables({
  catalog,
  existing,
  sentenceIds,
  wordIds,
}: {
  catalog: SourceCatalog;
  existing: ExistingIds;
  sentenceIds: IdMap;
  wordIds: IdMap;
}): TableCopy[] {
  const byWord = remap({ column: "word_id", ids: wordIds });
  const bySentence = remap({ column: "sentence_id", ids: sentenceIds });

  const steps = applyTransforms(catalog.library_steps, [
    byWord,
    bySentence,
    keepKnown({ column: "skill_id", known: new Set(getRowIds(catalog.skills)) }),
    keepKnown({ column: "item_id", known: new Set(getRowIds(catalog.items)) }),
    keepKnown({
      column: "media_asset_id",
      known: new Set([...getRowIds(catalog.media_assets), ...existing.mediaIds]),
    }),
    keepKnown({ column: "source_id", known: existing.sourceIds }),
  ]);

  return [
    ["lesson_words", byWord(catalog.lesson_words)],
    ["lesson_sentences", bySentence(catalog.lesson_sentences)],
    ["library_steps", steps],
    ["library_step_option_pictures", catalog.library_step_option_pictures],
    ["answer_explanations", catalog.answer_explanations],
  ];
}

export async function copyCatalog({
  catalog,
  destination,
  organizationId,
}: {
  catalog: SourceCatalog;
  destination: Client;
  organizationId: string;
}): Promise<IdMap> {
  const existing = await getExistingReferences({ catalog, destination });

  const { productIds, releaseIds } = await upsertProducts({
    destination,
    products: applyTransforms(catalog.products, [
      ...PRODUCT_SOURCE_COLUMNS.map((column) => keepKnown({ column, known: existing.sourceIds })),
      keepKnown({ column: PRODUCT_DOCUMENT_COLUMN, known: existing.documentIds }),
    ]),
    releases: keepKnown({ column: "source_id", known: existing.sourceIds })(
      catalog.product_releases,
    ),
  });

  const courseIds = await upsertCourses({
    catalog: {
      ...catalog,
      courses: applyTransforms(catalog.courses, [
        remap({ column: "product_id", ids: productIds }),
        remap({ column: "product_release_id", ids: releaseIds }),
        remap({ column: "uncomparable_release_id", ids: releaseIds }),
      ]),
    },
    destination,
  });

  logInfo(`Copied ${catalog.courses.rows.length} courses`);

  await copySkills({ destination, skills: catalog.skills });
  await copyTables({ destination, tables: getCurriculumTables({ catalog, courseIds, existing }) });

  const { sentenceIds, wordIds } = await upsertVocabulary({ catalog, destination, organizationId });

  logInfo(
    `Copied ${catalog.words.rows.length} words and ${catalog.sentences.rows.length} sentences`,
  );

  await copyTables({
    destination,
    tables: getLessonContentTables({ catalog, existing, sentenceIds, wordIds }),
  });

  return courseIds;
}
