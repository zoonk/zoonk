import { type OwnDb } from "../../teams/access/own-db";
import { type PracticeRun } from "../practice-run";

type Erased = Pick<PracticeRun, "channel" | "holdId" | "id">;

/**
 * Takes every word of these runs away. One no company paid for keeps its empty row, which nobody can open: the
 * free ones are counted by their rows, so deleting one never earns another.
 */
export async function eraseRuns(
  db: {
    practiceLine: Pick<OwnDb["practiceLine"], "deleteMany">;
    practiceRun: Pick<OwnDb["practiceRun"], "deleteMany" | "updateMany">;
  },
  runs: readonly Erased[],
): Promise<number> {
  const isFree = ({ channel, holdId }: Erased) => channel !== "colleague" && holdId === null;
  const toIds = (some: readonly Erased[]) => ({ in: some.map(({ id }) => id) });
  const free = toIds(runs.filter((run) => isFree(run)));

  await db.practiceLine.deleteMany({ where: { runId: free } });

  await db.practiceRun.updateMany({
    data: { copiedFromLine: null, ending: "dropped", mood: 0, page: {}, result: {} },
    where: { id: free },
  });

  await db.practiceRun.deleteMany({ where: { id: toIds(runs.filter((run) => !isFree(run))) } });

  return runs.length;
}
