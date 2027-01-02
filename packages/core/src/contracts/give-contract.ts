import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import {
  type ContractProduct,
  type Filter,
  type TransactionClient,
  db,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { z } from "zod";
import { fetchAiPriceMicros } from "../brands/billing/_utils/company-price";
import { lockBill } from "../brands/billing/_utils/lock-bill";
import { keepUploadedBlob } from "../library/sources/upload-blob";
import { type StaffSessionRefusal, getStaffSessionUser } from "../staff/_utils/staff-session";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";
import { type Signer, checkPlans } from "./check-plans";
import { PRODUCT_CONTRACTS } from "./contract";
import {
  CONTRACT_PLANS,
  type ContractInput,
  type ContractTerms,
  contractInputSchema,
} from "./contract-terms";
import { lockPlanDays, readHeldPlans } from "./held-plans";
import { listInstallments } from "./payment-days";
import { type HeldPlan, findChanged } from "./plan-changes";

export type GiveContractResult =
  | StaffSessionRefusal
  | StaffWriteHold
  | { message: string; status: "invalid" }
  /**
   * Plans it would change that `stops` didn't name. One paid by card is stopped in Stripe, unless the product
   * stops it by itself, and one somebody else signed for more places than this is theirs to change.
   */
  | { plans: HeldPlan[]; status: "coversOthers" | "hasPlan" | "paidByCard" }
  | { contractId: string; status: "given" }
  | { status: "notFound" };

function toDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function isPlanOf(product: ContractProduct, plan: string): boolean {
  const names: readonly string[] = CONTRACT_PLANS[product];
  return names.includes(plan);
}

function toPrice({ ai, price }: ContractTerms) {
  return {
    aiInside: ai?.inside ?? null,
    aiInsideUpTo: ai?.upTo ? BigInt(ai.upTo) : null,
    currency: price?.currency ?? null,
    payEveryMonths: price?.payEveryMonths ?? null,
    payHow: price?.payHow ?? null,
    price: price && BigInt(price.amount),
    priceUnit: price?.unit ?? ("everyone" as const),
  };
}

function findableRequest({
  organizationId,
  product,
  requestId,
}: {
  organizationId: string;
  product: ContractProduct;
  requestId: string;
}) {
  return {
    OR: [{ organizationId: { isNull: true } }, { organizationId }],
    id: requestId,
    product,
    state: "asked",
  } satisfies Filter<"organizationContracts">;
}

async function saveContract({
  aiPriceMicros,
  input: { coveredIds, facts, requestId, terms },
  organizationId,
  product,
  replacesIds,
  staffId,
  tx,
}: {
  aiPriceMicros: number;
  input: ContractInput;
  organizationId: string;
  product: ContractProduct;
  replacesIds: string[];
  staffId: string;
  tx: TransactionClient;
}): Promise<string> {
  // Its days are the contract's to say, so none is written here.
  const { id: subscriptionId } = foundRow(
    await tx
      .insert(tables.subscriptions)
      .values({
        aiPriceMicros,
        plan: terms.plan,
        provider: "zoonk",
        referenceId: organizationId,
        status: terms.price ? "active" : "trialing",
      })
      .returning({ id: tables.subscriptions.id }),
  );

  const data = {
    ...facts,
    ...toPrice(terms),
    coveredIds,
    endsOn: toDay(terms.endsOn),
    givenAt: new Date(),
    givenById: staffId,
    organizationId,
    people: terms.people,
    product,
    replacesIds,
    startsOn: toDay(terms.startsOn),
    state: "agreed" as const,
    subscriptionId,
  };

  const { id } = await (requestId
    ? tx
        .update(tables.organizationContracts)
        .set(data)
        .where(
          matching.organizationContracts(findableRequest({ organizationId, product, requestId })),
        )
        .returning({ id: tables.organizationContracts.id })
        .then(foundRow)
    : tx
        .insert(tables.organizationContracts)
        .values(data)
        .returning({ id: tables.organizationContracts.id })
        .then(foundRow));

  const rows = listInstallments(terms).map(({ amount, dueOn }) => ({
    amount: BigInt(amount),
    contractId: id,
    dueOn: toDay(dueOn),
    kind: "agreed" as const,
  }));

  if (rows.length > 0) {
    await tx.insert(tables.contractPayments).values(rows);
  }

  return id;
}

async function takeBack(
  tx: TransactionClient,
  { plans, staffId }: { plans: readonly HeldPlan[]; staffId: string },
): Promise<void> {
  if (plans.length > 0) {
    await tx
      .update(tables.organizationContracts)
      .set({ endedAt: new Date(), endedById: staffId, state: "takenBack" })
      .where(
        matching.organizationContracts({
          state: "agreed",
          subscriptionId: { in: plans.map(({ id }) => id) },
        }),
      );
  }
}

/**
 * The plan is open from its first day whether it's paid or not. It writes which ones it takes the place of, and
 * nothing on those: what was agreed for them stays, and they get their days again if this one is taken back.
 *
 * `endsCards` is for a product that ends a card's plan by itself on the contract's first day, so our team agrees
 * on one day and presses once. `onGiven` is what the product does in the same write.
 *
 * `findSigner` reads everyone whose plan days could meet these: a company alone, or a network with its
 * schools. It answers null for an organization that product doesn't know.
 */
export async function giveContract({
  approval,
  endsCards = false,
  findSigner,
  onGiven,
  organizationId,
  product,
  refuse,
  sent,
}: {
  approval?: PasskeyAssertion;
  endsCards?: boolean;
  findSigner: (organizationId: string) => Promise<Signer | null>;
  onGiven?: (tx: TransactionClient) => Promise<void>;
  organizationId: string;
  product: ContractProduct;
  /** Why it can have no contract at all now, for our team. */
  refuse?: (tx: TransactionClient) => Promise<string | null>;
  sent: unknown;
}): Promise<GiveContractResult> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const parsed = contractInputSchema.safeParse(sent);

  if (!parsed.success) {
    return { message: z.prettifyError(parsed.error), status: "invalid" };
  }

  const input = parsed.data;
  const { coveredIds, requestId, stops, terms } = input;
  const signer = await findSigner(organizationId);

  if (!signer) {
    return { status: "notFound" };
  }

  if (
    !isPlanOf(product, terms.plan) ||
    coveredIds.some((id) => organizationId !== signer.headId || !signer.memberIds.includes(id))
  ) {
    return { message: "That plan or one of the places it covers isn't theirs.", status: "invalid" };
  }

  if (terms.price?.unit === "personMonth" && !PRODUCT_CONTRACTS[product].countsPeople) {
    return {
      message: "Nobody counts its people each month. Agree on one price.",
      status: "invalid",
    };
  }

  if (
    requestId &&
    (await db.$count(
      tables.organizationContracts,
      matching.organizationContracts(findableRequest({ organizationId, product, requestId })),
    )) === 0
  ) {
    return { status: "notFound" };
  }

  const asked = {
    coveredIds,
    endsOn: toDay(terms.endsOn),
    referenceId: organizationId,
    startsOn: toDay(terms.startsOn),
  };

  const readPlans = (client: TransactionClient) =>
    readHeldPlans({ db: client, family: signer, now: new Date(), product });

  const check = async (tx: TransactionClient) => {
    const why = await refuse?.(tx);

    return why
      ? { message: why, status: "invalid" as const }
      : checkPlans({
          asked,
          endsCards,
          family: signer,
          plans: await readPlans(tx),
          product,
          stops,
        });
  };

  // Asked before the passkey too, so nobody signs what's about to be refused.
  const early = await check(db);

  if (early) {
    return early;
  }

  // Kept for the contract's life. Asked before the passkey too, since nothing can be given without it.
  const aiPriceMicros = await fetchAiPriceMicros();

  const gate = await approveStaffWrite({
    approval,
    write: { input: JSON.stringify(input), kind: "giveContract", organizationId, product },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (input.facts.fileUrl) {
    await keepUploadedBlob(input.facts.fileUrl);
  }

  return db.transaction(async (tx) => {
    // First, as whoever saves a card's plan does, so no month closes while its days are being given away.
    await lockBill(tx, organizationId);
    await lockPlanDays(tx, { headId: signer.headId, product });
    const refused = await check(tx);

    if (refused) {
      return refused;
    }

    const { stops: stopped, takesBack } = findChanged({
      asked,
      family: signer,
      plans: await readPlans(tx),
    });

    // A card's last day follows from this contract's first one, and needs nobody to name it.
    const replacesIds = stopped.filter(({ isCard }) => !isCard).map(({ id }) => id);
    await takeBack(tx, { plans: takesBack, staffId: gate.userId });

    const contractId = await saveContract({
      aiPriceMicros,
      input,
      organizationId,
      product,
      replacesIds,
      staffId: gate.userId,
      tx,
    });

    await onGiven?.(tx);
    return { contractId, status: "given" as const };
  });
}
