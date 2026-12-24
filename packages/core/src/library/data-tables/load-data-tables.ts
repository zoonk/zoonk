import "server-only";
import {
  type ConfirmedDataTable,
  confirmedDataTableSchema,
} from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DataTable, type Filter, type TransactionClient, asc, db, desc } from "@zoonk/db";

const MAX_SKILL_TABLES = 6;

const CONFIRMED_FILTER = {
  observations: { isNotNull: true },
  sourceHash: { isNotNull: true },
  sourceId: { isNotNull: true },
  title: { isNotNull: true },
  url: { isNotNull: true },
} satisfies Filter<"dataTables">;

export function toConfirmedDataTable(row: Omit<DataTable, "cells">): ConfirmedDataTable | null {
  return confirmedDataTableSchema.safeParse(row).data ?? null;
}

/** Internal workflow bridge: the confirmed tables a lesson was linked to, in the order they were linked. */
export async function loadLessonDataTables(
  lessonId: string,
  client: TransactionClient = db,
): Promise<ConfirmedDataTable[]> {
  const links = await client.query.lessonDataTables.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.dataTableId)],
    where: { dataTable: CONFIRMED_FILTER, lessonId },
    with: { dataTable: { columns: { cells: false } } },
  });

  return links.flatMap((link) => toConfirmedDataTable(link.dataTable) ?? []);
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

  const dataTables = await db.query.dataTables.findMany({
    columns: { cells: false },
    limit: MAX_SKILL_TABLES,
    orderBy: (row) => [desc(row.checkedAt), asc(row.id)],
    where: {
      ...CONFIRMED_FILTER,
      lessons: { lesson: { skills: { skillId: { in: [...skillIds] } }, visibility: "public" } },
    },
  });

  return dataTables.flatMap((table) => toConfirmedDataTable(table) ?? []);
}
