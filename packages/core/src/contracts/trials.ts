import "server-only";
import {
  type ContractProduct,
  type TransactionClient,
  asc,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { type Contract } from "./contract";
import { type ContractPlan } from "./contract-terms";
import { readContracts } from "./read-contracts";

/** One that somebody started by coming in, unlike a trial our team gives. */
export function isOwnTrial({
  givenById,
  price,
  subscriptionId,
}: Pick<Contract, "givenById" | "price" | "subscriptionId">): boolean {
  return subscriptionId !== null && givenById === null && price === null;
}

/** The first one this person started by themselves, for somebody else than `organizationId`. */
export async function readFirstTrial({
  contactEmail,
  organizationId,
  ...asked
}: {
  contactEmail: string;
  db: TransactionClient;
  now: Date;
  organizationId: string;
  product: ContractProduct;
}): Promise<Contract | null> {
  const first = await asked.db.query.organizationContracts.findFirst({
    columns: { id: true, organizationId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      contactEmail,
      givenById: { isNull: true },
      organizationId: { ne: organizationId },
      price: { isNull: true },
      product: asked.product,
      spendsFromId: { isNull: true },
      subscriptionId: { isNotNull: true },
    },
  });

  if (!first?.organizationId) {
    return null;
  }

  const contracts = await readContracts({ ...asked, organizationIds: [first.organizationId] });
  return contracts.find(({ id }) => id === first.id) ?? null;
}

/** Nobody of ours gives it, so `contact` is whoever started it. */
export async function writeTrial(
  tx: TransactionClient,
  {
    contact: { email, name },
    plan,
    ...trial
  }: {
    contact: { email: string; name: string };
    endsOn: Date;
    organizationId: string;
    plan: ContractPlan;
    product: ContractProduct;
    /** Whose amount it spends. Left out for its own. */
    spendsFromId?: string;
    startsOn: Date;
  },
): Promise<void> {
  const { id: subscriptionId } = foundRow(
    await tx
      .insert(tables.subscriptions)
      .values({ plan, provider: "zoonk", referenceId: trial.organizationId, status: "trialing" })
      .returning({ id: tables.subscriptions.id }),
  );

  await tx
    .insert(tables.organizationContracts)
    .values({
      ...trial,
      contactEmail: email,
      contactName: name || email,
      givenAt: new Date(),
      state: "agreed",
      subscriptionId,
    });
}

/** Until this day, as if nobody ended it before, and from now on with an amount of its own. */
export async function lengthenTrial(
  tx: TransactionClient,
  { contractId, endsOn }: { contractId: string; endsOn: Date },
): Promise<void> {
  foundRow(
    await tx
      .update(tables.organizationContracts)
      .set({
        endedAt: null,
        endedById: null,
        endedOn: null,
        endedWhy: null,
        endsOn,
        spendsFromId: null,
      })
      .where(eq(tables.organizationContracts.id, contractId))
      .returning({ id: tables.organizationContracts.id }),
  );
}

export async function endTrials(
  tx: TransactionClient,
  {
    lastDay,
    now,
    subscriptionIds,
    why,
  }: { lastDay: Date; now: Date; subscriptionIds: readonly string[]; why: string },
): Promise<void> {
  await tx
    .update(tables.organizationContracts)
    .set({ endedAt: now, endedOn: lastDay, endedWhy: why })
    .where(matching.organizationContracts({ subscriptionId: { in: [...subscriptionIds] } }));
}
