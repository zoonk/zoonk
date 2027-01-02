import "server-only";
import { type ContractProduct, type OrganizationContract, db, tables } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type ContractFacts, type ContractPlan, type ContractTerms } from "./contract-terms";
import { listInstallments } from "./payment-days";

const A_USUAL_SCHOOL = 500;

export type SeededPrice = NonNullable<ContractTerms["price"]>;

export type SeededContract = Partial<ContractFacts> & {
  endsOn: string;
  /** Payments due before this day were made. */
  paidUntil?: string;
  people?: number;
  plan: ContractPlan;
  price?: SeededPrice;
  startsOn: string;
};

/** What our team would have given in Admin. Seeds and tests only. */
export async function seedContract({
  contract: { endsOn, paidUntil = "", people = A_USUAL_SCHOOL, plan, price, startsOn, ...facts },
  ids: { contractId, organizationId, subscriptionId },
  product,
  timeZone,
}: {
  contract: SeededContract;
  ids: { contractId: string; organizationId: string; subscriptionId: string };
  product: ContractProduct;
  timeZone: string;
}): Promise<void> {
  await db
    .insert(tables.subscriptions)
    .values({
      id: subscriptionId,
      plan,
      provider: "zoonk",
      referenceId: organizationId,
      status: price ? "active" : "trialing",
    })
    .onConflictDoNothing();

  const [made] = await db
    .insert(tables.organizationContracts)
    .values({
      ...facts,
      currency: price?.currency,
      endsOn: parseIsoDay(endsOn),
      givenAt: getStartOfLocalDay({ localDate: parseIsoDay(startsOn), timeZone }),
      id: contractId,
      organizationId,
      payEveryMonths: price?.payEveryMonths,
      payHow: price?.payHow,
      people,
      price: price && BigInt(price.amount),
      product,
      startsOn: parseIsoDay(startsOn),
      state: "agreed",
      subscriptionId,
    })
    .onConflictDoNothing()
    .returning({ id: tables.organizationContracts.id });

  // Its days count from today, so the same seed on another day would add every payment again.
  if (!made) {
    return;
  }

  const payments = listInstallments({ endsOn, price: price ?? null, startsOn }).map(
    ({ amount, dueOn }) => ({
      amount: BigInt(amount),
      contractId,
      dueOn: parseIsoDay(dueOn),
      kind: "agreed" as const,
      paidOn: dueOn < paidUntil ? parseIsoDay(dueOn) : null,
    }),
  );

  if (payments.length > 0) {
    await db.insert(tables.contractPayments).values(payments).onConflictDoNothing();
  }
}

/** Somebody who asked to talk, before we had anybody of that name. */
export async function seedRequest(
  request: Pick<
    OrganizationContract,
    | "askedFor"
    | "contactEmail"
    | "contactName"
    | "contactPhone"
    | "contactRole"
    | "createdAt"
    | "id"
    | "product"
  >,
): Promise<void> {
  await db.insert(tables.organizationContracts).values(request).onConflictDoNothing();
}
