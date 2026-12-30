import { type TransactionClient, matching, tables } from "@zoonk/db";

/** Only for a brand nobody looked for yet, so what its company chose, or took off, stays. */
export async function saveFoundLinks(
  tx: TransactionClient,
  { links, organizationId }: { links: string[]; organizationId: string },
): Promise<void> {
  await tx
    .update(tables.organizations)
    .set({ links })
    .where(matching.organizations({ id: organizationId, links: { isNull: true } }));
}
