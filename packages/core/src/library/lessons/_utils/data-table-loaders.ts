import "server-only";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";

/** Placeholder until the data-table lookup lands: no lesson has confirmed tables yet. */
export async function loadLessonDataTables(_lessonId: string): Promise<ConfirmedDataTable[]> {
  return [];
}

/** Placeholder until the data-table lookup lands: no skill has confirmed tables yet. */
export async function loadSkillDataTables(
  _skillIds: readonly string[],
): Promise<ConfirmedDataTable[]> {
  return [];
}
