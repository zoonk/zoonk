import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { loadSkillDataTables } from "@zoonk/core/library/data-tables/load-data-tables";
import {
  type ItemSetDataRequest,
  nameItemSetData,
} from "@zoonk/core/library/data-tables/name-data";
import { findDataTablesForWriter } from "../research/find-data-tables-for-writer";

async function loadSkillDataStep(skillIds: string[]) {
  "use step";
  return loadSkillDataTables(skillIds);
}

async function nameItemSetDataStep(input: Parameters<typeof nameItemSetData>[0]) {
  "use step";
  return nameItemSetData(input);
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
