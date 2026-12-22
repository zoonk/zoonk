import { type TransactionClient, sql } from "@zoonk/db";

const BRAND_LOCK_NAMESPACE = 51_884;

export async function lockBrandProducts(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  await tx.$queryRaw(
    sql`SELECT pg_advisory_xact_lock(${BRAND_LOCK_NAMESPACE}::int, hashtext(${organizationId}))::text`,
  );
}

export async function isManaged(tx: TransactionClient, organizationId: string) {
  return tx.brandSite.findFirst({
    where: {
      OR: [
        { claimedAt: { not: null } },
        { removedAt: { not: null } },
        { state: { in: ["refused", "needsProof", "unreadable"] } },
      ],
      organizationId,
    },
  });
}

export async function currentProduct(tx: TransactionClient, productId: string) {
  const product = await tx.product.findUniqueOrThrow({ where: { id: productId } });

  const releases = await tx.productRelease.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { productId },
  });

  return { newReleaseIds: [], product, releases };
}
