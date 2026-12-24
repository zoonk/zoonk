import "server-only";
import {
  type ConfirmedDataTable,
  confirmedDataTableSchema,
} from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import {
  type DataTable,
  type Filter,
  type TransactionClient,
  and,
  prisma,
  related,
} from "@zoonk/db";

const MAX_SKILL_TABLES = 6;

const isConfirmed: Filter<"DataTable"> = (table) =>
  and(
    table.observations.isNotNull(),
    table.sourceHash.isNotNull(),
    table.sourceId.isNotNull(),
    table.title.isNotNull(),
    table.url.isNotNull(),
  );

/** A table without its page's cells, which can hold thousands. */
export const DATA_TABLE_COLUMNS = [
  "checkedAt",
  "createdAt",
  "geography",
  "id",
  "language",
  "measure",
  "observations",
  "period",
  "population",
  "publication",
  "publisher",
  "requestKey",
  "sourceHash",
  "sourceId",
  "title",
  "unit",
  "updatedAt",
  "url",
] as const satisfies readonly (keyof DataTable)[];

export function toConfirmedDataTable(row: Omit<DataTable, "cells">): ConfirmedDataTable | null {
  return confirmedDataTableSchema.safeParse(row).data ?? null;
}

/** Internal workflow bridge: the confirmed tables a lesson was linked to, in the order they were linked. */
export async function loadLessonDataTables(
  lessonId: string,
  db: TransactionClient = prisma,
): Promise<ConfirmedDataTable[]> {
  const links = await db.orm.public.LessonDataTable.where({ lessonId })
    .where((link) => link.dataTable.some(isConfirmed))
    .orderBy([(link) => link.createdAt.asc(), (link) => link.dataTableId.asc()])
    .select("dataTableId")
    .include("dataTable", (table) => table.select(...DATA_TABLE_COLUMNS))
    .all();

  return links.flatMap((link) => toConfirmedDataTable(related(link.dataTable)) ?? []);
}

/**
 * Internal workflow bridge: the confirmed tables linked to public lessons that teach any of these
 * skills, most recently checked first. A private lesson's tables were named from one learner's
 * words, so they never reach other learners' questions. Only the lesson links decide, never a match of terms, so a question
 * shows only data a lesson on its skill was written with.
 */
export async function loadSkillDataTables(
  skillIds: readonly string[],
): Promise<ConfirmedDataTable[]> {
  if (skillIds.length === 0) {
    return [];
  }

  const tables = await prisma.orm.public.DataTable.where(isConfirmed)
    .where((table) =>
      table.lessons.some((link) =>
        link.lesson.some((lesson) =>
          and(
            lesson.skills.some((tag) => tag.skillId.in([...skillIds])),
            lesson.visibility.eq("public"),
          ),
        ),
      ),
    )
    .orderBy([(table) => table.checkedAt.desc(), (table) => table.id.asc()])
    .limit(MAX_SKILL_TABLES)
    .select(...DATA_TABLE_COLUMNS)
    .all();

  return tables.flatMap((table) => toConfirmedDataTable(table) ?? []);
}
