import "server-only";
import { prisma } from "@zoonk/db";
import { giveLot, listLots } from "./give-out";

type Given = { assignmentId: string; organizationId: string };

/** For the workflow that gives to more people than one write holds. */
export function listLotsToGive(given: Given): Promise<string[][]> {
  return listLots(prisma, given);
}

/** Run twice, it gives and writes once. */
export async function giveOneLot({
  personIds,
  ...given
}: Given & { isRedated?: boolean; personIds: string[] }): Promise<void> {
  await prisma.$transaction((tx) => giveLot(tx, { ...given, now: new Date(), personIds }));
}
