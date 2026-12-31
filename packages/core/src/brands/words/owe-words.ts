import { type Filter, type TransactionClient, eq, matching, tables } from "@zoonk/db";

/** For a write that puts a course on a brand's page. */
export async function oweTopics(tx: TransactionClient, organizationId: string): Promise<void> {
  await tx
    .update(tables.organizations)
    .set({ topicAttempts: 0, topicsOwedAt: new Date() })
    .where(eq(tables.organizations.id, organizationId));
}

/** For a write that gives a brand's page another language. A new product owes its words already. */
export async function oweProductWords(
  tx: TransactionClient,
  where: Filter<"products">,
): Promise<void> {
  await tx
    .update(tables.products)
    .set({ wordAttempts: 0, wordsOwedAt: new Date() })
    .where(matching.products(where));
}
