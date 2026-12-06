import "server-only";
import {
  type ConfirmedDataTable,
  confirmedDataTableSchema,
} from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DataTable, DbNull, prisma } from "@zoonk/db";

/** A practice set offers a few tables, so its writer reads each one closely. */
const MAX_SKILL_TABLES = 6;

const CONFIRMED_FILTER = {
  observations: { not: DbNull },
  sourceHash: { not: null },
  sourceId: { not: null },
  title: { not: null },
  url: { not: null },
} as const;

export function toConfirmedDataTable(row: Omit<DataTable, "cells">): ConfirmedDataTable | null {
  return confirmedDataTableSchema.safeParse(row).data ?? null;
}

/** Internal workflow bridge: the confirmed tables a lesson was linked to, in the order they were linked. */
export async function loadLessonDataTables(lessonId: string): Promise<ConfirmedDataTable[]> {
  const links = await prisma.lessonDataTable.findMany({
    include: { dataTable: { omit: { cells: true } } },
    orderBy: [{ createdAt: "asc" }, { dataTableId: "asc" }],
    where: { dataTable: CONFIRMED_FILTER, lessonId },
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

  const tables = await prisma.dataTable.findMany({
    omit: { cells: true },
    orderBy: [{ checkedAt: "desc" }, { id: "asc" }],
    take: MAX_SKILL_TABLES,
    where: {
      ...CONFIRMED_FILTER,
      lessons: {
        some: {
          lesson: { skills: { some: { skillId: { in: [...skillIds] } } }, visibility: "public" },
        },
      },
    },
  });

  return tables.flatMap((table) => toConfirmedDataTable(table) ?? []);
}
