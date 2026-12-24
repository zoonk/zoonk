import "server-only";
import { prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { listWorkNeeds, readOpenWorks } from "../work/_utils/open-works";
import { type WorkNeed } from "../work/work-facts";
import { type ShownWork } from "./given";

/**
 * What each of somebody's open works still asks of them, in order, read and decided as the finish does. What the
 * law asks depends on facts of the company a person doesn't see, so only what's left comes out. Whoever calls it
 * found these works in that person's own list.
 */
export async function readNeeds({
  now,
  organizationId,
  works,
}: {
  now: Date;
  organizationId: string;
  works: readonly ShownWork[];
}): Promise<ReadonlyMap<string, WorkNeed[]>> {
  const workIds = works.flatMap(({ doneOn, id }) => (doneOn ? [] : [id]));

  if (workIds.length === 0) {
    return new Map();
  }

  const open = await readOpenWorks(systemDb(prisma, organizationId), { now, workIds });
  return new Map(open.map((one) => [one.work.id, listWorkNeeds(one)]));
}
