import "server-only";
import { prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { listWorkNeeds, readOpenWorks } from "./_utils/open-works";
import { type WorkNeed } from "./work-facts";

/** What each of somebody's open works still asks for, in order, by the same rule that ends it. */
export async function readWorkNeeds({
  now,
  organizationId,
  workIds,
}: {
  now: Date;
  organizationId: string;
  /** Works the caller already read as theirs. */
  workIds: readonly string[];
}): Promise<Map<string, WorkNeed[]>> {
  const works = await readOpenWorks(systemDb(prisma, organizationId), { now, workIds });

  return new Map(
    works.map((open) => [open.work.id, open.work.doneOn ? [] : listWorkNeeds(open)] as const),
  );
}
