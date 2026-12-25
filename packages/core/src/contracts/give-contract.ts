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
import { addIsoDays, parseIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { keepUploadedBlob } from "../library/sources/upload-blob";
import { type StaffSessionRefusal, getStaffSessionUser } from "../staff/_utils/staff-session";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";
import { type PlanFamily, claimPlanDays, findPlansOnDays, listCovered } from "./claim-plan-days";
import {
  CONTRACT_PLANS,
  type ContractInput,
  type ContractTerms,
  contractInputSchema,
} from "./contract-terms";
import { readHeldPlans } from "./find-plans";
import { listPayments } from "./payment-days";
import { type HeldPlan } from "./plan-days";
import { shortenContract, toMoments } from "./shorten-contract";

export type GiveContractResult =
  | StaffSessionRefusal
  | StaffWriteHold
  | { message: string; status: "invalid" }
  /**
   * Plans already on those days that `stops` didn't name. One paid by card is stopped in Stripe, and one
   * somebody else signed for more places than this is theirs to change.
   */
  | { plans: HeldPlan[]; status: "coversOthers" | "hasPlan" | "paidByCard" }
  | { contractId: string; status: "given" }
  | { status: "notFound" };

type Signer = PlanFamily & { timeZone: string };

function checkPlans({
  asked,
  family,
  plans,
  stops,
}: {
  asked: Pick<HeldPlan, "coveredIds" | "referenceId">;
  family: PlanFamily;
  plans: HeldPlan[];
  stops: readonly string[];
}) {
  if (plans.some(({ provider }) => provider !== "zoonk")) {
    return { plans, status: "paidByCard" as const };
  }

  const covered = new Set(listCovered(asked, family));

  const leavesOthers = plans.some(
    (plan) =>
      plan.referenceId !== asked.referenceId &&
      listCovered(plan, family).some((id) => !covered.has(id)),
  );

  if (leavesOthers) {
    return { plans, status: "coversOthers" as const };
  }

  return plans.some(({ id }) => !stops.includes(id)) ? { plans, status: "hasPlan" as const } : null;
}

function toPrice({ price }: ContractTerms) {
  return {
    currency: price?.currency ?? null,
    payEveryMonths: price?.payEveryMonths ?? null,
    payHow: price?.payHow ?? null,
    price: price && BigInt(price.amount),
    priceUnit: price?.unit ?? ("everyone" as const),
  };
}

/** A request this plan can answer: one from nobody we knew yet, or from this same organization. */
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
  signer,
  staffId,
  tx,
}: {
  input: ContractInput;
  organizationId: string;
  product: ContractProduct;
  signer: Signer;
  staffId: string;
  tx: TransactionClient;
}): Promise<string> {
  const { endsAt, startsAt } = toMoments({ ...terms, timeZone: signer.timeZone });

  const { id: subscriptionId } = foundRow(
    await tx
      .insert(tables.subscriptions)
      .values({
        periodEnd: endsAt,
        periodStart: startsAt,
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
    endsOn: parseIsoDay(terms.endsOn),
    givenAt: new Date(),
    givenById: staffId,
    organizationId,
    people: terms.people,
    product,
    startsOn: parseIsoDay(terms.startsOn),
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

  const rows = listPayments(terms).map(({ amount, dueOn }) => ({
    amount: amount === null ? null : BigInt(amount),
    contractId: id,
    dueOn: parseIsoDay(dueOn),
  }));

  if (rows.length > 0) {
    await tx.insert(tables.contractPayments).values(rows);
  }

  return id;
}

/**
 * What was agreed by phone or on paper becomes a plan, open from its first day whether it's paid or not.
 *
 * `findSigner` reads, for one product, everyone whose plan days could meet these: a company alone, or a
 * network with its schools. It answers null for an organization that product doesn't know, and is asked again
 * once no other plan can come in, in case that one is being deleted.
 */
export async function giveContract({
  approval,
  findSigner,
  organizationId,
  product,
  sent,
}: {
  approval?: PasskeyAssertion;
  findSigner: (organizationId: string, client?: TransactionClient) => Promise<Signer | null>;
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
  const plans: readonly string[] = CONTRACT_PLANS[product];
  const signer = await findSigner(organizationId);

  if (!signer) {
    return { status: "notFound" };
  }

  if (
    !plans.includes(terms.plan) ||
    coveredIds.some((id) => organizationId !== signer.headId || !signer.memberIds.includes(id))
  ) {
    return { message: "That plan or one of the places it covers isn't theirs.", status: "invalid" };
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
    ...toMoments({ ...terms, timeZone: signer.timeZone }),
    coveredIds,
    referenceId: organizationId,
  };

  // Asked before the passkey too, so nobody signs what's about to be refused.
  const held = await readHeldPlans({ organizationIds: signer.memberIds, product });

  const early = checkPlans({
    asked,
    family: signer,
    plans: findPlansOnDays({ asked, family: signer, plans: held }),
    stops,
  });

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
    const onDays = await claimPlanDays({ asked, family: signer, product, tx });

    if (!(await findSigner(organizationId, tx))) {
      return { status: "notFound" as const };
    }

    const refused = checkPlans({ asked, family: signer, plans: onDays, stops });

    if (refused) {
      return refused;
    }

    const lastDay = addIsoDays({ day: terms.startsOn, days: -1 });

    for (const { id } of onDays) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await shortenContract({
        lastDay,
        staffId: gate.userId,
        subscriptionId: id,
        timeZone: signer.timeZone,
        tx,
        why: null,
      });
    }

    const contractId = await saveContract({
      input,
      organizationId,
      product,
      signer,
      staffId: gate.userId,
      tx,
    });

    return { contractId, status: "given" as const };
  });
}
