import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { owePageNoticeIfPublic } from "../people/publish/page-notice";
import { owePlusMocks } from "./owe-plus-mocks";

/** What starting a subscription owes: their mocks, and their public page at an address of its own. */
export async function owePlusStart(tx: TransactionClient, userId: string): Promise<void> {
  await owePlusMocks(tx, userId);
  await owePageNoticeIfPublic(tx, { userId });
}

/** Their public page opens on Zoonk again. */
export async function owePlusEnd(tx: TransactionClient, userId: string): Promise<void> {
  await owePageNoticeIfPublic(tx, { userId });
}
