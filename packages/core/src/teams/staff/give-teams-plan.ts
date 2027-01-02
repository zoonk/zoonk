import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type TransactionClient } from "@zoonk/db";
import { openContractMonths } from "../../brands/billing/_utils/period";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { ensureRate } from "../../companies/money/month-money";
import { endContract } from "../../contracts/change-contract";
import { contractInputSchema } from "../../contracts/contract-terms";
import { type GiveContractResult, giveContract } from "../../contracts/give-contract";
import { writeZoonkHistory } from "../access/history";
import { getTeamsTag } from "../access/run-teams-capability";
import { endAiCeiling } from "../money/_utils/ai-ceiling";
import { fixTeamsCurrency, listTeamsBillSettings } from "../money/_utils/teams-bill-settings";
import { keepOwned } from "../people/keep-owned";
import { letWaitingIn } from "../people/let-waiting-in";
import { findTeamsSigner } from "./teams-customers-db";

const NO_AI = "Say if the AI they use is on their bill, or in the price up to an amount.";

const NO_RATE = "We couldn't read today's exchange rate. Try again in a few minutes.";

const CLOSED = "This company is closed. Its owner opens it again first.";

async function isClosed(tx: TransactionClient, organizationId: string): Promise<boolean> {
  const [company] = await listTeamsBillSettings(tx, [organizationId]);
  return company?.closedAt !== null;
}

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
 * It opens on its first day, paid or not. A card's plan pays until the day before, by that same day and in this
 * one press: our hourly job cancels it in Stripe once that day came.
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

  // One nobody runs anymore closes, and takes no plan until somebody opens it again.
  await keepOwned(organizationId);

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
    findSigner: findTeamsSigner,
    onGiven: async (tx) => {
      const now = new Date();
      await fixTeamsCurrency(tx, { currency, organizationId });

      // Our team knows who it is, so nothing of ours holds its AI anymore, before its first day too.
      await endAiCeiling(tx, { now, organizationId });
      await openContractMonths(tx, { now, organizationId });

      await writeZoonkHistory(tx, {
        entry: { after: { plan: "contract" }, before: null, what: "givePlan" },
        organizationId,
      });
    },
    organizationId,
    product: "teams",
    // Nobody could get in, and each day would be on its bill.
    refuse: async (tx) => ((await isClosed(tx, organizationId)) ? CLOSED : null),
    sent,
  });

  if (given.status !== "given") {
    return given;
  }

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
