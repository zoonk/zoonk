import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type TransactionClient, db } from "@zoonk/db";
import { latest, toIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { openContractMonths, openPeriod } from "../../brands/billing/_utils/period";
import { askForUsed } from "../../brands/billing/bill-contract-period";
import { syncCompanySubscription } from "../../brands/billing/handle-company-event";
import { moveMonths } from "../../brands/billing/move-months";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { ensureRate } from "../../companies/money/month-money";
import { endContract } from "../../contracts/change-contract";
import { getStart } from "../../contracts/contract";
import { contractInputSchema } from "../../contracts/contract-terms";
import {
  type GiveContractResult,
  type GivenContract,
  giveContract,
} from "../../contracts/give-contract";
import { readContracts } from "../../contracts/read-contracts";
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
  const now = new Date();

  const [periods, plans] = await Promise.all([
    tx.query.brandPeriods.findMany({ where: { closedAt: { isNotNull: true }, organizationId } }),
    listCompanyPlans(tx, { now, organizationIds: [organizationId] }),
  ]);

  const days = periods
    .map((period) => getChargedDays({ now, period, plans, timeZone }).charged)
    .filter(({ from, to }) => from <= to);

  return days.length > 0 ? latest(...days.map(({ to }) => to)) : null;
}

/** Ends a card's plan when the contract already began. The hourly run does it for any other, or if Stripe's down. */
async function endCard(organizationId: string): Promise<void> {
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
      reportFailure("A company's card goes on beside its contract", { error, key: organizationId });
    }
  }
}

/**
 * The months it already had open here. What was used since its first day under a contract that loses those days is
 * on its bill with them, and a contract it stops at the end of a month is asked for what that one added.
 */
async function openMonths(
  tx: TransactionClient,
  { changedIds, contractId, now, organizationId }: GivenContract & { organizationId: string },
): Promise<void> {
  await openContractMonths(tx, { now, organizationId });
  const organizationIds = [organizationId];
  const contracts = await readContracts({ db: tx, now, organizationIds, product: "teams" });
  const contract = contracts.find(({ id }) => id === contractId);
  const from = contract && getStart(contract);

  if (!from || from > now) {
    return;
  }

  const month = await openPeriod(tx, { now, organizationId });

  if (month) {
    await moveMonths(tx, { from, subscriptionIds: changedIds, to: month });
  }

  for (const stopped of contracts) {
    const { stopsOn, subscriptionId } = stopped;

    if (stopsOn && subscriptionId && contract.replacesIds.includes(subscriptionId)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await askForUsed(tx, { contract: stopped, day: stopsOn });
    }
  }
}

/**
 * It opens on its first day, paid or not. A card's plan pays until the day before, by that same day and in this
 * one press.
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

      return paidUntil && new Date(startsOn) <= paidUntil
        ? `It already has a bill for the days until ${toIsoDay(paidUntil)}. Start this one after that.`
        : null;
    },
    findSigner: findTeamsSigner,
    onGiven: async (tx, saved) => {
      await fixTeamsCurrency(tx, { currency, organizationId });

      // Our team knows who it is, so nothing of ours holds its AI anymore, before its first day too.
      await endAiCeiling(tx, { now: saved.now, organizationId });
      await openMonths(tx, { ...saved, organizationId });

      await writeZoonkHistory(tx, {
        entry: { after: { plan: "contract" }, before: null, what: "givePlan" },
        organizationId,
      });
    },
    organizationId,
    product: "teams",
    sent,
  });

  if (given.status !== "given") {
    return given;
  }

  await endCard(organizationId);
  await letWaitingIn(organizationId);
  revalidateCourseContent([getTeamsTag(organizationId)]);
  return given;
}

/** After its last day nothing new starts. */
export async function endTeamsPlan({
  organizationId,
  ...asked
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

  const ended = await endContract({ ...asked, family: signer, product: "teams" });

  if (ended.status === "done") {
    revalidateCourseContent([getTeamsTag(organizationId)]);
  }

  return ended;
}
