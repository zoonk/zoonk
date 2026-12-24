import "server-only";
import { prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { finishWork } from "./finish-work";

/** How many works one step looks at. */
const LOT = 50;

/**
 * After a company turned practice off, or took a practice, a signature or a test away from a course: each course
 * somebody began is looked at again, and the ones that waited only for that are done. `finishWork` decides. Null
 * once there's nothing left to look at.
 */
export async function finishWaiting({
  after,
  organizationId,
}: {
  after?: string;
  organizationId: string;
}): Promise<string | null> {
  const works = await systemDb(prisma, organizationId).teamsWork.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    take: LOT,
    where: {
      doneOn: null,
      id: after ? { gt: after } : undefined,
      kind: "training",
      startedOn: { not: null },
    },
  });

  await Promise.all(
    works.map(({ id }) =>
      prisma.$transaction((tx) => finishWork(tx, { now: new Date(), organizationId, workId: id })),
    ),
  );

  return works.length === LOT ? (works.at(-1)?.id ?? null) : null;
}
