import { type TransactionClient, and, or, queryRows, sql } from "@zoonk/db";

const BRAND_LOCK_NAMESPACE = 51_884;

export async function lockBrandProducts(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  await queryRows(
    sql`SELECT pg_advisory_xact_lock(${BRAND_LOCK_NAMESPACE}::int, hashtext(${organizationId}))::text`,
    {},
    tx,
  );
}

export async function isManaged(tx: TransactionClient, organizationId: string) {
  return tx.orm.public.BrandSite.where((row) =>
    and(
      or(
        row.claimedAt.isNotNull(),
        row.removedAt.isNotNull(),
        row.state.in(["refused", "needsProof", "unreadable"]),
      ),
      row.organizationId.eq(organizationId),
    ),
  ).first();
}

export async function currentProduct(tx: TransactionClient, productId: string) {
  const product = await tx.orm.public.Product.where({ id: productId }).firstOrThrow();

  const releases = await tx.orm.public.ProductRelease.where({ productId })
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
    .all();

  return { newReleaseIds: [], product, releases };
}
