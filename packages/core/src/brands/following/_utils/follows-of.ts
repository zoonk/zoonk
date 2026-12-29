import { type Filter, type TransactionClient, matching, tables } from "@zoonk/db";

/** Not one kept for a last team, which nobody follows by until its page is given back. */
export const LIVE_FOLLOW = { handoverId: { isNull: true } } satisfies Filter<"follows">;

/** Of a company, or of anything it makes, those kept for a last team included. */
function ofCompany(organizationId: string): Filter<"follows"> {
  return { OR: [{ organizationId }, { product: { organizationId } }] };
}

/** Following a company, or anything it makes. */
export function followsOf(organizationId: string): Filter<"follows"> {
  return { ...ofCompany(organizationId), ...LIVE_FOLLOW };
}

type Tie = { organizationId: string; userId: string };

/** Someone follows nothing of a company anymore, and a last team that gets its page back sees none of it. */
export async function endFollows(
  tx: TransactionClient,
  { organizationId, userId }: Tie,
): Promise<void> {
  await tx.delete(tables.follows).where(matching.follows({ ...ofCompany(organizationId), userId }));
}

/**
 * After someone stopped following one of a company's pages, under the team's lock. With none left, the
 * company stops seeing them, and so does a last team that gets its page back.
 */
export async function endAgreementWithoutFollows(
  tx: TransactionClient,
  { organizationId, userId }: Tie,
): Promise<void> {
  const left = await tx.$count(
    tables.follows,
    matching.follows({ ...followsOf(organizationId), userId }),
  );

  if (left > 0) {
    return;
  }

  await endFollows(tx, { organizationId, userId });
  const data = { followAgreedAt: null };

  await tx
    .update(tables.brandPeople)
    .set(data)
    .where(matching.brandPeople({ organizationId, userId }));

  await tx
    .update(tables.brandHandoverAgreements)
    .set(data)
    .where(matching.brandHandoverAgreements({ handover: { organizationId }, userId }));
}
