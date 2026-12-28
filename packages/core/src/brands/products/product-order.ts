import { type TransactionClient, asc, eq, tables } from "@zoonk/db";

/** The page's order: the products someone placed, then the oldest first. */
export const PRODUCT_ORDER = (row: typeof tables.products) => [
  asc(row.position),
  asc(row.createdAt),
  asc(row.id),
];

/** Gives every product of a company a place, in the order `arrange` makes of the one they have. */
export async function placeProducts(
  tx: TransactionClient,
  {
    arrange,
    organizationId,
  }: {
    arrange: (
      products: readonly { archivedAt: Date | null; id: string; position: number | null }[],
    ) => readonly string[];
    organizationId: string;
  },
): Promise<void> {
  const products = await tx.query.products.findMany({
    columns: { archivedAt: true, id: true, position: true },
    orderBy: PRODUCT_ORDER,
    where: { organizationId },
  });

  const now = new Map(products.map(({ id, position }) => [id, position]));

  for (const [position, id] of arrange(products).entries()) {
    if (now.get(id) !== position) {
      // oxlint-disable-next-line no-await-in-loop -- One connection runs a transaction's writes in turn.
      await tx.update(tables.products).set({ position }).where(eq(tables.products.id, id));
    }
  }
}

/** `ids` in front, in their order, and the rest as they were. */
export function putFirst(ids: readonly string[], products: readonly { id: string }[]): string[] {
  const rest = products.map(({ id }) => id).filter((id) => !ids.includes(id));
  return [...ids, ...rest];
}
