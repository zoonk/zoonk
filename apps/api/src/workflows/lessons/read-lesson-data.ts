import { type CallWait } from "@zoonk/ai/provider-options";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { generateNamedData } from "@zoonk/ai/tasks/data-tables/name-data";
import {
  linkLessonDataTables,
  loadLessonDataInput,
} from "@zoonk/core/library/data-tables/lesson-data-input";
import { loadLessonDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import { type ContentAnalytics, toContentAnalytics } from "../_shared/content-analytics";
import { findDataTablesForWriter } from "../research/find-data-tables-for-writer";

type LessonDataRequest = {
  analytics?: ContentAnalytics;
  lessonId: string;
  workflowRunId: string;
  wait?: CallWait;
};

async function nameLessonDataStep({ analytics, lessonId, wait, workflowRunId }: LessonDataRequest) {
  "use step";

  const lesson = await loadLessonDataInput(lessonId);

  if (!lesson) {
    return null;
  }

  const { data } = await generateNamedData({
    ...lesson.prompt,
    analytics: toContentAnalytics({ analytics, scope: lesson, workflowRunId }),
    wait,
  });

  return { privateInput: lesson.prompt.isPrivate, requests: data.data };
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
