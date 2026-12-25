import { type PracticeRun, inArray, tables } from "@zoonk/db";
import { type Changing, type TableOf } from "../../teams/access/open-door";

type Erased = Pick<PracticeRun, "channel" | "holdId" | "id">;

type OwnRunTable = TableOf<"practiceLines" | "practiceRuns">;

/** What both doors that hold somebody's practices can do. */
type ErasingDb = {
  delete: <Table extends OwnRunTable>(table: Table) => Changing<Table>;
  update: (table: TableOf<"practiceRuns">) => {
    set: (
      values: Pick<PracticeRun, "ending" | "mood" | "page" | "result">,
    ) => Changing<TableOf<"practiceRuns">>;
  };
};

/**
 * Takes every word of these runs away. One no company paid for keeps its empty row, which nobody can open: the
 * free ones are counted by their rows, so deleting one never earns another.
 */
export async function eraseRuns(db: ErasingDb, runs: readonly Erased[]): Promise<number> {
  const isFree = ({ channel, holdId }: Erased) => channel !== "colleague" && holdId === null;
  const free = runs.filter((run) => isFree(run)).map(({ id }) => id);
  const paid = runs.filter((run) => !isFree(run)).map(({ id }) => id);

  await db.delete(tables.practiceLines).where(inArray(tables.practiceLines.runId, free));

  await db
    .update(tables.practiceRuns)
    .set({ ending: "dropped", mood: 0, page: {}, result: {} })
    .where(inArray(tables.practiceRuns.id, free));

  await db.delete(tables.practiceRuns).where(inArray(tables.practiceRuns.id, paid));

  return runs.length;
}
