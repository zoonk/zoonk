import { type CallWait } from "@zoonk/ai/provider-options";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { generateNamedData } from "@zoonk/ai/tasks/data-tables/name-data";
import { loadSkillDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import { type ItemSetTarget } from "@zoonk/core/lookahead/item-set-targets";
import { type ContentAnalytics, toContentAnalytics } from "../_shared/content-analytics";
import { findDataTablesForWriter } from "../research/find-data-tables-for-writer";

type ItemSetDataRequest = {
  analytics?: ContentAnalytics;
  target: ItemSetTarget;
  workflowRunId: string;
  wait?: CallWait;
};

async function loadSkillDataStep(skillIds: string[]) {
  "use step";
  return loadSkillDataTables(skillIds);
}

async function nameItemSetDataStep({ analytics, target, wait, workflowRunId }: ItemSetDataRequest) {
  "use step";

  const [first] = target.skills;

  if (!first) {
    return null;
  }

  const privateInput = target.skills.some((skill) => skill.ownerId !== null);

  const { data } = await generateNamedData({
    analytics: toContentAnalytics({ analytics, scope: first, workflowRunId }),
    country: first.country ?? undefined,
    courseTitle: first.exam?.name ?? first.name,
    examName: first.exam?.name ?? undefined,
    isPrivate: privateInput,
    language: first.language,
    skills: target.skills.map((skill) => `${skill.name}: ${skill.description}`),
    wait,
  });

  return { privateInput, requests: data.data };
}

export async function readItemSetData(input: ItemSetDataRequest): Promise<ConfirmedDataTable[]> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- Data only grounds the writer: without it the set is still written from the skills.
  const [named, linked] = await Promise.allSettled([
    nameItemSetDataStep(input),
    loadSkillDataStep(input.target.skills.map(({ id }) => id)),
  ]);

  const found =
    named.status === "fulfilled" && named.value
      ? await findDataTablesForWriter({
          ...named.value,
          analytics: input.analytics,
          cachedOnly: input.wait === "learner",
        })
      : [];

  const tables = [...found, ...(linked.status === "fulfilled" ? linked.value : [])];
  return [...new Map(tables.map((table) => [table.id, table])).values()];
}
