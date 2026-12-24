import "server-only";
import { prisma } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { askBilling } from "../../brands/billing/ask-billing";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { changeTeams, getTeamsTag, runTeamsCapability } from "../access/run-teams-capability";
import { refuse } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { oweMessages } from "../messages/owe-message";
import { listOwnerIds } from "./_utils/teams-bill-settings";

const MAX_WORDS = 1000;

/** Whoever runs it never types a card, so an owner gets their words and one button. */
export const askOwnerToPay = defineTeamsChange({
  input: z.strictObject({ words: z.string().trim().min(1).max(MAX_WORDS) }),
  name: "askOwnerToPay",
  needs: "runs",
  output: z.object({ asked: z.int().positive() }),
  reach: "company",
  run: async ({ actor, now, tx }, { words }) => {
    const { organizationId, personId } = actor;

    if (await hasLivePlan(organizationId, { db: tx, now })) {
      return refuse("alreadyPaying");
    }

    const personIds = await listOwnerIds(tx, organizationId);

    if (personIds.length === 0) {
      return refuse("noOwner");
    }

    await oweMessages(tx, { about: personId, kind: "askedToPay", personIds, words });
    return { after: { words }, before: null, output: { asked: personIds.length } };
  },
  tool: false,
});

/** What an owner did with the plan at Stripe, kept in the history once Stripe took it. */
export const recordPlanChange = defineTeamsChange({
  input: z.strictObject({ change: z.enum(["canceled", "resumed"]) }),
  name: "recordPlanChange",
  needs: "owns",
  output: z.object({}),
  reach: "company",
  run: (_given, { change }) =>
    Promise.resolve({ after: { plan: change }, before: null, output: {} }),
  tool: false,
});

type Opened = { returnTo: string; status: "open" } | { status: "forbidden" | "refused" };

/** Never a tool: an AI that may read the bill, in an owner's name, can't pay it or stop it. */
export const authorizePayer = defineTeamsRead({
  input: z.strictObject({}),
  name: "authorizePayer",
  needs: "owns",
  output: z.object({ organizationId: uuidSchema(), userId: uuidSchema() }),
  reach: "company",
  run: ({ actor: { organizationId, userId } }) => Promise.resolve({ organizationId, userId }),
  tool: false,
});

async function findPayer(company: string) {
  const answer = await runTeamsCapability({ capability: authorizePayer, company, sent: {} });

  if (answer.status !== "ready") {
    return null;
  }

  const { organizationId, userId } = authorizePayer.output.parse(answer.data);

  const { email } = await prisma.user.findUniqueOrThrow({
    select: { email: true },
    where: { id: userId },
  });

  return { email, organizationId };
}

/** Stripe's page to add a card. `words` say the price of a person there, whose own price says zero. */
export async function openCheckout({
  company,
  locale,
  page,
  words,
}: {
  company: string;
  locale: string;
  /** Where they come back to, after the company's address. */
  page?: string;
  words: string;
}): Promise<Opened> {
  const payer = await findPayer(company);

  if (!payer) {
    return { status: "forbidden" };
  }

  const ask = { ask: "openTeamsCheckout", ...payer, locale, page, words } as const;
  const { returnTo } = await askBilling(ask);
  return returnTo ? { returnTo, status: "open" } : { status: "refused" };
}

/** Stripe's page with the card and the billing details. */
export async function openCardPage(company: string): Promise<Opened> {
  const payer = await findPayer(company);

  if (!payer) {
    return { status: "forbidden" };
  }

  const { organizationId } = payer;
  const { returnTo } = await askBilling({ ask: "openTeamsPortal", organizationId });
  return returnTo ? { returnTo, status: "open" } : { status: "refused" };
}

/** Stops the plan at the end of its month, or keeps it after all. */
export async function changePlan({
  change,
  company,
}: {
  change: "canceled" | "resumed";
  company: string;
}): Promise<{ status: "done" | "forbidden" | "refused" }> {
  const payer = await findPayer(company);

  if (!payer) {
    return { status: "forbidden" };
  }

  const { status } = await askBilling({
    ask: change === "canceled" ? "cancelTeamsPlan" : "resumeTeamsPlan",
    organizationId: payer.organizationId,
  });

  if (status === "refused") {
    return { status };
  }

  const recorded = await changeTeams(recordPlanChange, { company, input: { change } });

  // Stripe has done it, so the owner hears it's done, and we hear that the history missed it.
  if (recorded.status !== "ready") {
    reportFailure("An owner changed a company's plan and its history missed it", { key: change });
  }

  return { status: "done" };
}

/** Back from Stripe's page: true once the plan is saved, whether or not its event reached us. */
export async function confirmPayment(company: string): Promise<boolean> {
  const payer = await findPayer(company);

  if (!payer) {
    return true;
  }

  const { organizationId } = payer;
  const { isUnsaved } = await askBilling({ ask: "confirmCheckout", organizationId });

  // The API saved it, and this app's pages still say nobody pays.
  if (!isUnsaved) {
    revalidateCacheTags([getTeamsTag(organizationId)]);
  }

  return !isUnsaved;
}

/** Each bill's own page at Stripe, by the month it's for. Empty for a contract. */
export async function listBillPages(company: string): Promise<Map<string, string>> {
  const payer = await findPayer(company);

  if (!payer) {
    return new Map();
  }

  const { organizationId } = payer;
  const { invoices } = await askBilling({ ask: "listInvoices", organizationId });

  return new Map(
    invoices.flatMap(({ periodId, url }) => (periodId && url ? [[periodId, url] as const] : [])),
  );
}
