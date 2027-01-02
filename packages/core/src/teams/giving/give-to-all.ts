import "server-only";
import { db } from "@zoonk/db";
import { giveLot, listLots } from "./give-out";

type Given = { assignmentId: string; organizationId: string };

export function listLotsToGive(given: Given): Promise<string[][]> {
  return listLots(db, given);
}

export async function giveOneLot({
  personIds,
  ...given
}: Given & { isRedated?: boolean; isRescheduled?: boolean; personIds: string[] }): Promise<void> {
  await db.transaction((tx) => giveLot(tx, { ...given, now: new Date(), personIds }));
}
