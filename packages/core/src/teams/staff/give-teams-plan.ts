import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { openPeriod } from "../../brands/billing/_utils/period";
import { syncCompanySubscription } from "../../brands/billing/handle-company-event";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { endContract } from "../../contracts/change-contract";
import { contractInputSchema } from "../../contracts/contract-terms";
import { type GiveContractResult, giveContract } from "../../contracts/give-contract";
import { toDay, toMoments } from "../../contracts/shorten-contract";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { writeZoonkHistory } from "../access/history";
import { getTeamsTag } from "../access/run-teams-capability";
import { endAiCeiling } from "../money/_utils/ai-ceiling";
import { fixTeamsCurrency } from "../money/_utils/teams-bill-settings";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";
import { letWaitingIn } from "../people/let-waiting-in";
import { findTeamsSigner } from "./teams-customers-db";

const NO_AI = "Say if the AI they use is on their bill, or in the price up to an amount.";

function findProblem(sent: unknown, signer: { country: string; currency: string | null }) {
  const { data } = contractInputSchema.safeParse(sent);

  if (!data?.terms.price) {
    return null;
  }

  const { ai, price } = data.terms;
  const currency = price.currency.toLowerCase();
  const fixed = signer.currency ?? getBillCurrency(signer.country);

  if (!ai) {
    return NO_AI;
  }

  if (!BILL_CURRENCIES.some((code) => code === currency) || currency !== fixed) {
    return `This company is billed in ${fixed.toUpperCase()}.`;
  }

  return null;
}

/**
 * It opens on its first day, paid or not, and its first month opens here when that day is today or passed.
 */
export async function giveTeamsPlan({
  approval,
  organizationId,
  sent,
}: {
  approval?: PasskeyAssertion;
  organizationId: string;
  sent: unknown;
}): Promise<GiveContractResult> {
  const signer = await findTeamsSigner(organizationId);

  if (!signer) {
    return { status: "notFound" };
  }

  const problem = findProblem(sent, signer);

  if (problem) {
    return { message: problem, status: "invalid" };
  }

  const given = await giveContract({
    approval,
    findSigner: findTeamsSigner,
    organizationId,
    product: "teams",
    sent,
  });

  if (given.status !== "given") {
    return given;
  }

  await db.transaction(async (tx) => {
    await fixTeamsCurrency(tx, {
      currency: signer.currency ?? getBillCurrency(signer.country),
      organizationId,
    });

    // Our team knows who it is, so nothing of ours holds its AI anymore, before its first day too.
    await endAiCeiling(tx, { now: new Date(), organizationId });
    await openPeriod(tx, { now: new Date(), organizationId });

    await writeZoonkHistory(tx, {
      entry: { after: { plan: "contract" }, before: null, what: "givePlan" },
      organizationId,
    });
  });

  await letWaitingIn(organizationId);
  revalidateCourseContent([getTeamsTag(organizationId)]);
  return given;
}

async function isPastItsLastDay({
  contractId,
  organizationId,
  timeZone,
}: {
  contractId: string;
  organizationId: string;
  timeZone: string;
}): Promise<boolean> {
  const contract = isUuid(contractId)
    ? await db.query.organizationContracts.findFirst({
        columns: { endedAt: true, endsOn: true },
        where: { id: contractId, organizationId, state: "agreed" },
      })
    : null;

  const today = getIsoDay({ now: new Date(), timeZone });
  return Boolean(contract?.endsOn && !contract.endedAt && contract.endsOn < toDay(today));
}

/**
 * A contract that went on after its last day, which closed nothing. It ran until the day our team says now.
 */
async function endLateContract({
  approval,
  contractId,
  lastDay,
  timeZone,
  why,
}: {
  approval?: PasskeyAssertion;
  contractId: string;
  lastDay: string;
  timeZone: string;
  why: string;
}) {
  const gate = await approveStaffWrite({
    approval,
    write: { contractId, kind: "endContract", lastDay, timeZone, why },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (
    !why.trim() ||
    !z.iso.date().safeParse(lastDay).success ||
    lastDay < getIsoDay({ now: new Date(), timeZone })
  ) {
    return { status: "invalid" as const };
  }

  await db.transaction(async (tx) => {
    const { subscriptionId } = foundRow(
      await tx
        .update(tables.organizationContracts)
        .set({
          endedAt: new Date(),
          endedById: gate.userId,
          endedWhy: why.trim(),
          endsOn: toDay(lastDay),
        })
        .where(matching.organizationContracts({ endedAt: { isNull: true }, id: contractId }))
        .returning(),
    );

    const { endsAt } = toMoments({ endsOn: lastDay, startsOn: lastDay, timeZone });

    foundRow(
      await tx
        .update(tables.subscriptions)
        .set({ canceledAt: new Date(), periodEnd: endsAt })
        .where(eq(tables.subscriptions.id, subscriptionId ?? undefined))
        .returning({ id: tables.subscriptions.id }),
    );
  });

  return { status: "done" as const };
}

export async function endTeamsPlan({
  approval,
  contractId,
  lastDay,
  organizationId,
  why,
}: {
  approval?: PasskeyAssertion;
  contractId: string;
  lastDay: string;
  organizationId: string;
  why: string;
}) {
  const signer = await findTeamsSigner(organizationId);

  if (!signer) {
    return { status: "notFound" as const };
  }

  const ending = { approval, contractId, lastDay, timeZone: signer.timeZone, why };

  const ended = (await isPastItsLastDay({ contractId, organizationId, timeZone: signer.timeZone }))
    ? await endLateContract(ending)
    : await endContract(ending);

  if (ended.status === "done") {
    revalidateCourseContent([getTeamsTag(organizationId)]);
  }

  return ended;
}

/**
 * It stops paying there the day its contract starts. Stripe ends the plan at that moment, and its last people
 * and AI go on a last bill to the card.
 */
export async function stopTeamsCard({
  approval,
  organizationId,
  startsOn,
}: {
  approval?: PasskeyAssertion;
  organizationId: string;
  startsOn: string;
}) {
  const gate = await approveStaffWrite({
    approval,
    write: { kind: "stopTeamsCard", organizationId, startsOn },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const signer = await findTeamsSigner(organizationId);

  const plan = await db.query.subscriptions.findFirst({
    where: {
      endedAt: { isNull: true },
      plan: TEAMS_PLAN.name,
      provider: "stripe",
      referenceId: organizationId,
    },
  });

  if (!signer || !plan?.stripeSubscriptionId || !z.iso.date().safeParse(startsOn).success) {
    return { status: "notFound" as const };
  }

  const endsAt = getStartOfLocalDay({ localDate: toDay(startsOn), timeZone: signer.timeZone });

  await (endsAt <= new Date()
    ? stripeClient.subscriptions.cancel(plan.stripeSubscriptionId, { prorate: false })
    : stripeClient.subscriptions.update(plan.stripeSubscriptionId, {
        cancel_at: Math.floor(endsAt.getTime() / 1000),
        proration_behavior: "none",
      }));

  await syncCompanySubscription(plan.stripeSubscriptionId);
  return { status: "done" as const };
}
