import "server-only";
import { type ReadsOf } from "../access/in-schools";
import { oweTallies } from "../results/owe-tallies";
import { rebuildMastery } from "./rebuild-mastery";

type Rebuild = Parameters<typeof rebuildMastery>[0];

/**
 * What every change to a right or wrong answer leaves behind: what each student knows is worked out again, and
 * the school's counts are owed. Whatever writes `WorkAnswer` ends here.
 */
export async function followAnswers({
  assignmentIds,
  ...rebuild
}: Rebuild & {
  assignmentIds: readonly string[];
  db: ReadsOf<"assignments"> & Rebuild["db"];
}): Promise<void> {
  await rebuildMastery(rebuild);
  await oweTallies(rebuild.db, { assignmentIds });
}
