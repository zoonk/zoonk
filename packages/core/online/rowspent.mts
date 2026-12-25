import { type World, fact, note } from "./base.mts";
import { database } from "./sign-in.mts";

type Call = { costUsd: number | null; failed: boolean | null; payerOrganizationId: string | null; task: string };

const sum = (calls: readonly Call[]) => calls.reduce((all, { costUsd }) => all + (costUsd ?? 0), 0).toFixed(4);

/** Every AI call this test version recorded in the last `hours`, whoever paid. */
export async function rowspent(_world: World, { hours = "6" }: Record<string, string> = {}) {
  const { db } = await database();
  const since = new Date(Date.now() - Number(hours) * 3_600_000);
  const calls: Call[] = await db.query.aiCalls.findMany({
    columns: { costUsd: true, failed: true, payerOrganizationId: true, task: true },
    where: { createdAt: { gte: since } },
  });
  for (const [task, some] of Map.groupBy(calls, (call) => call.task)) note("TASK", task, some.length, sum(some));
  const paid = calls.filter((call) => call.payerOrganizationId !== null);
  const unpaid = calls.filter((call) => call.payerOrganizationId === null);
  const open = calls.filter((call) => call.costUsd === null).length;
  const failed = calls.filter((call) => call.failed).length;
  fact("spent", `COST\t${calls.length} calls in ${hours} h: $${sum(calls)}; companies' $${sum(paid)}, nobody's $${sum(unpaid)}; ${open} with no cost yet, ${failed} failed`);
}
