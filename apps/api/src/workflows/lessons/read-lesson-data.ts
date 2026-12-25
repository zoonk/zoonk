import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { linkLessonDataTables } from "@zoonk/core/library/data-tables/lesson-data-input";
import { type LessonDataRequest, nameLessonData } from "@zoonk/core/library/data-tables/name-data";
import { findDataTablesForWriter } from "../research/find-data-tables-for-writer";

async function nameLessonDataStep(input: Parameters<typeof nameLessonData>[0]) {
  "use step";
  return nameLessonData(input);
}

async function linkLessonDataStep({
  lessonId,
  tables,
}: {
  lessonId: string;
  tables: readonly ConfirmedDataTable[];
}) {
  "use step";

  await linkLessonDataTables({ lessonId, tableIds: tables.map(({ id }) => id) });
}

export async function readLessonData(input: LessonDataRequest): Promise<void> {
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

  await linkLessonDataStep({ lessonId: input.lessonId, tables });
}
