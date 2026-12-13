import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { linkLessonDataTables } from "@zoonk/core/library/data-tables/lesson-data-input";
import { loadLessonDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import { type LessonDataRequest, nameLessonData } from "@zoonk/core/library/data-tables/name-data";
import { findDataTablesForWriter } from "../research/find-data-tables-for-writer";

async function nameLessonDataStep(input: Parameters<typeof nameLessonData>[0]) {
  "use step";
  return nameLessonData(input);
}

async function loadLinkedDataStep({
  lessonId,
  tables,
}: {
  lessonId: string;
  tables: readonly ConfirmedDataTable[];
}) {
  "use step";

  await linkLessonDataTables({ lessonId, tableIds: tables.map(({ id }) => id) });
  return loadLessonDataTables(lessonId);
}

export async function readLessonData(input: LessonDataRequest): Promise<ConfirmedDataTable[]> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Data only grounds the writer: without it the lesson is still written.
  const [named] = await Promise.allSettled([nameLessonDataStep(input)]);

  const tables =
    named.status === "fulfilled" && named.value
      ? await findDataTablesForWriter({
          ...named.value,
          analytics: input.analytics,
          cachedOnly: input.wait === "learner",
        })
      : [];

  return loadLinkedDataStep({ lessonId: input.lessonId, tables });
}
