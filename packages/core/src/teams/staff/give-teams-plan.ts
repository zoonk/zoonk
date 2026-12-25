import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type TransactionClient, db } from "@zoonk/db";
import { latest, toIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { isUuid } from "@zoonk/utils/uuid";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { openContractMonths } from "../../brands/billing/_utils/period";
import { syncCompanySubscription } from "../../brands/billing/handle-company-event";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { readContractRuns } from "../../companies/money/find-live-plan";
import { ensureRate } from "../../companies/money/month-money";
import { endContract } from "../../contracts/change-contract";
import { contractInputSchema } from "../../contracts/contract-terms";
import { type GiveContractResult, giveContract } from "../../contracts/give-contract";
import { toDay } from "../../contracts/shorten-contract";
import { writeZoonkHistory } from "../access/history";
import { getTeamsTag } from "../access/run-teams-capability";
import { endAiCeiling } from "../money/_utils/ai-ceiling";
import { getChargedDays, listCompanyPlans } from "../money/_utils/plan-days";
import { fixTeamsCurrency } from "../money/_utils/teams-bill-settings";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";
import { letWaitingIn } from "../people/let-waiting-in";
import { findTeamsSigner } from "./teams-customers-db";

const NO_AI = "Say if the AI they use is on their bill, or in the price up to an amount.";

const NO_RATE = "We couldn't read today's exchange rate. Try again in a few minutes.";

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

/** A day on a bill that's closed is paid for already, so nothing that starts now has it again. */
async function findPaidUntil(
  tx: TransactionClient,
  { organizationId, timeZone }: { organizationId: string; timeZone: string },
): Promise<Date | null> {
  const [periods, plans] = await Promise.all([
    tx.query.brandPeriods.findMany({ where: { closedAt: { isNotNull: true }, organizationId } }),
    listCompanyPlans(tx, [organizationId]),
  ]);

  const days = periods
    .map((period) => getChargedDays({ now: new Date(), period, plans, timeZone }).charged)
    .filter(({ from, to }) => from <= to);

  return days.length > 0 ? latest(...days.map(({ to }) => to)) : null;
}

/** Stripe's copy of a card's plan follows the contract. The hourly run does it when Stripe doesn't answer now. */
async function followWithCard(organizationId: string): Promise<void> {
  const cards = await db.query.subscriptions.findMany({
    columns: { stripeSubscriptionId: true },
    where: {
      endedAt: { isNull: true },
      plan: TEAMS_PLAN.name,
      provider: "stripe",
      referenceId: organizationId,
      stripeSubscriptionId: { isNotNull: true },
    },
  });

  // One at a time: each closes periods the next one reads.
  for (const { stripeSubscriptionId } of cards) {
    // oxlint-disable-next-line no-await-in-loop -- Two subscriptions of one company share its bills.
    const { error } = await safeAsync(() => syncCompanySubscription(stripeSubscriptionId ?? ""));

    if (error) {
      reportFailure("A company's card doesn't follow its contract yet", {
        error,
        key: organizationId,
      });
    }
  }
}

/**
 * It opens on its first day, paid or not, and the months it already had open here. A card's plan ends the day
 * before, by that same day and in this one press.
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

  const currency = signer.currency ?? getBillCurrency(signer.country);

  // Its first month can't open without one, here or in our hourly job.
  if (!(await ensureRate(currency))) {
    return { message: NO_RATE, status: "invalid" };
  }

  const given = await giveContract({
    approval,
    endsCards: true,
    findProblem: async (tx, { startsOn }) => {
      const paidUntil = await findPaidUntil(tx, { organizationId, timeZone: signer.timeZone });

      return paidUntil && toDay(startsOn) <= paidUntil
        ? `It already has a bill for the days until ${toIsoDay(paidUntil)}. Start this one after that.`
        : null;
    },
    findSigner: findTeamsSigner,
    organizationId,
    product: "teams",
    sent,
  });

  if (given.status !== "given") {
    return given;
  }

  await db.transaction(async (tx) => {
    await lockBill(tx, organizationId);
    await fixTeamsCurrency(tx, { currency, organizationId });

    // Our team knows who it is, so nothing of ours holds its AI anymore, before its first day too.
    await endAiCeiling(tx, { now: new Date(), organizationId });
    await openContractMonths(tx, { now: new Date(), organizationId });

    await writeZoonkHistory(tx, {
      entry: { after: { plan: "contract" }, before: null, what: "givePlan" },
      organizationId,
    });
  });

  await followWithCard(organizationId);
  await letWaitingIn(organizationId);
  revalidateCourseContent([getTeamsTag(organizationId)]);
  return given;
}

/** Whether it's still to come or going on. Another one that began took its place for good. */
async function isAhead({
  contractId,
  organizationId,
}: {
  contractId: string;
  organizationId: string;
}): Promise<boolean> {
  const [contract, runs] = await Promise.all([
    isUuid(contractId)
      ? db.query.organizationContracts.findFirst({
          columns: { subscriptionId: true },
          where: { id: contractId, organizationId, state: "agreed" },
        })
      : null,
    readContractRuns(db, { organizationId, planName: TEAMS_PLAN.name }),
  ]);

  const run = runs.find(({ id }) => id === contract?.subscriptionId);
  return run !== undefined && (run.endsAt === null || run.endsAt > new Date());
}

/** After its last day nothing new starts. A card it was going to replace goes on when it never started. */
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

  if (!signer || !(await isAhead({ contractId, organizationId }))) {
    return { status: "notFound" as const };
  }

  const { timeZone } = signer;
  const ended = await endContract({ approval, contractId, goesOn: true, lastDay, timeZone, why });

  if (ended.status === "done") {
    await followWithCard(organizationId);
    revalidateCourseContent([getTeamsTag(organizationId)]);
  }

  return ended;
}
