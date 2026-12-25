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
import { lockBill } from "../brands/billing/_utils/lock-bill";
import { keepUploadedBlob } from "../library/sources/upload-blob";
import { type StaffSessionRefusal, getStaffSessionUser } from "../staff/_utils/staff-session";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";
import { PRODUCT_CONTRACTS } from "./contract";
import {
  CONTRACT_PLANS,
  type ContractInput,
  type ContractTerms,
  contractInputSchema,
} from "./contract-terms";
import { lockPlanDays, readHeldPlans } from "./held-plans";
import { listInstallments } from "./payment-days";
import { type HeldPlan, type PlanFamily, findChanged, leavesOthers } from "./plan-changes";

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

type Signer = PlanFamily & { timeZone: string };
type NewPlan = Parameters<typeof findChanged>[0]["asked"];

function toDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function checkPlans({
  asked,
  endsCards,
  family,
  plans,
  stops,
}: {
  asked: NewPlan;
  endsCards: boolean;
  family: PlanFamily;
  plans: readonly HeldPlan[];
  stops: readonly string[];
}) {
  const changed = Object.values(findChanged({ asked, family, plans })).flat();

  if (!endsCards && changed.some(({ isCard }) => isCard)) {
    return { plans: changed, status: "paidByCard" as const };
  }

  if (changed.some((plan) => leavesOthers({ asked, family, plan }))) {
    return { plans: changed, status: "coversOthers" as const };
  }

  return changed.some(({ id }) => !stops.includes(id))
    ? { plans: changed, status: "hasPlan" as const }
    : null;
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
  input: { coveredIds, facts, requestId, terms },
  organizationId,
  product,
  replacesIds,
  staffId,
  tx,
}: {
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

/** Nothing of theirs was billed, or this one's first day would be refused. */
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

type FindProblem = (tx: TransactionClient, terms: ContractTerms) => Promise<string | null>;

export type GivenContract = {
  /** The plans that lose days to it, taken back or stopped. */
  changedIds: string[];
  contractId: string;
  now: Date;
};

/**
 * The plan is open from its first day whether it's paid or not. It writes which ones it takes the place of, and
 * nothing on those: what was agreed for them stays, and they get their days again if this one is taken back.
 *
 * `endsCards` is for a product that ends a card's plan by itself on the contract's first day, so our team agrees
 * on one day and presses once. `findProblem` says why this product can't start one then, asked before the passkey
 * and again in the write. `onGiven` is what the product does in the same write.
 *
 * `findSigner` reads everyone whose plan days could meet these: a company alone, or a network with its
 * schools. It answers null for an organization that product doesn't know.
 */
export async function giveContract({
  approval,
  endsCards = false,
  findProblem,
  findSigner,
  onGiven,
  organizationId,
  product,
  sent,
}: {
  approval?: PasskeyAssertion;
  endsCards?: boolean;
  findProblem?: FindProblem;
  findSigner: (organizationId: string) => Promise<Signer | null>;
  onGiven?: (tx: TransactionClient, given: GivenContract) => Promise<void>;
  organizationId: string;
  product: ContractProduct;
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
  const names: readonly string[] = CONTRACT_PLANS[product];
  const signer = await findSigner(organizationId);

  if (!signer) {
    return { status: "notFound" };
  }

  if (
    !names.includes(terms.plan) ||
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
    const message = await findProblem?.(tx, terms);

    if (message) {
      return { message, status: "invalid" as const };
    }

    return checkPlans({ asked, endsCards, family: signer, plans: await readPlans(tx), stops });
  };

  // Asked before the passkey too, so nobody signs what's about to be refused.
  const early = await check(db);

  if (early) {
    return early;
  }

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

    const plans = await readPlans(tx);
    const { stops: stopped, takesBack } = findChanged({ asked, family: signer, plans });
    const replacesIds = stopped.map(({ id }) => id);
    await takeBack(tx, { plans: takesBack, staffId: gate.userId });

    const contractId = await saveContract({
      input,
      organizationId,
      product,
      replacesIds,
      staffId: gate.userId,
      tx,
    });

    const changedIds = [...takesBack.map(({ id }) => id), ...replacesIds];
    await onGiven?.(tx, { changedIds, contractId, now: new Date() });
    return { contractId, status: "given" as const };
  });
}
