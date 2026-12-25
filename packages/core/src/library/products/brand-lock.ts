import { type TransactionClient, asc, foundRow, sql } from "@zoonk/db";

const BRAND_LOCK_NAMESPACE = 51_884;

export async function lockBrandProducts(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(${BRAND_LOCK_NAMESPACE}::int, hashtext(${organizationId}))::text`,
  );
}

export async function isManaged(tx: TransactionClient, organizationId: string) {
  return tx.query.brandSites
    .findFirst({
      where: {
        OR: [
          { claimedAt: { isNotNull: true } },
          { removedAt: { isNotNull: true } },
          { state: { in: ["refused", "needsProof", "unreadable"] } },
        ],
        organizationId,
      },
    })
    .then((row) => row ?? null);
}

export async function currentProduct(tx: TransactionClient, productId: string) {
  const product = foundRow(await tx.query.products.findFirst({ where: { id: productId } }));

  const releases = await tx.query.productReleases.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { productId },
  });

  return { newReleaseIds: [], product, releases };
}
