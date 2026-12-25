import { db } from "@zoonk/db";
import "server-only";
import { systemDb } from "../access/system-db";
import { finishWork } from "./finish-work";

const LOT = 50;

/**
 * After a company turned practice off, or took a practice, a signature or a test away from a course, the
 * works that waited only for that are done. `finishWork` decides. Null once there's nothing left to look at.
 */
export async function finishWaiting({
  after,
  organizationId,
}: {
  after?: string;
  organizationId: string;
}): Promise<string | null> {
  const works = await systemDb(db, organizationId).query.teamsWorks.findMany({
    columns: { id: true },
    limit: LOT,
    orderBy: { id: "asc" },
    where: { doneOn: { isNull: true }, kind: "training", ...(after && { id: { gt: after } }) },
  });

  await Promise.all(
    works.map(({ id }) =>
      db.transaction((tx) => finishWork(tx, { now: new Date(), organizationId, workId: id })),
    ),
  );

  return works.length === LOT ? (works.at(-1)?.id ?? null) : null;
}
