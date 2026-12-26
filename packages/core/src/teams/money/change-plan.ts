import "server-only";
import { db, foundRow } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { askBilling, pressBilling } from "../../brands/billing/ask-billing";
import { type BillingPressAnswer } from "../../brands/billing/billing-ask";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { changeTeams, getTeamsTag, runTeamsCapability } from "../access/run-teams-capability";
import { refuse } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import { oweMessages, sendSoon } from "../messages/owe-message";
import { listOwnerIds } from "./_utils/teams-bill-settings";

const MAX_WORDS = 1000;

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
    await sendSoon(tx, actor);
    return { after: { words }, before: null, output: { asked: personIds.length } };
  },
  tool: false,
});

const recordPlanChange = defineTeamsChange({
  input: z.strictObject({ change: z.enum(["canceled", "resumed"]) }),
  name: "recordPlanChange",
  needs: "owns",
  output: z.object({}),
  reach: "company",
  run: (_given, { change }) =>
    Promise.resolve({ after: { plan: change }, before: null, output: {} }),
  tool: false,
});

type Opened =
  | { returnTo: string; status: "open" }
  /** Paid already, as in another tab: there's no page to open, and this one shows the plan. */
  | { status: "done" }
  | { status: "forbidden" | "refused" };

function toOpened(answer: BillingPressAnswer, organizationId: string): Opened {
  if (answer.status === "refused" && answer.problem === "alreadySubscribed") {
    revalidateCacheTags([getTeamsTag(organizationId)]);
    return { status: "done" };
  }

  return answer.status === "done" && answer.returnTo
    ? { returnTo: answer.returnTo, status: "open" }
    : { status: "refused" };
}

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

  const { email } = foundRow(
    await db.query.users.findFirst({ columns: { email: true }, where: { id: userId } }),
  );

  return { email, organizationId };
}

/** `words` say the price of a person on Stripe's page, whose own price says zero. */
export async function openCheckout({
  company,
  locale,
  page,
  words,
}: {
  company: string;
  locale: string;
  page?: string;
  words: string;
}): Promise<Opened> {
  const payer = await findPayer(company);

  if (!payer) {
    return { status: "forbidden" };
  }

  const ask = { ask: "openTeamsCheckout", ...payer, locale, page, words } as const;
  return toOpened(await pressBilling(ask), payer.organizationId);
}

export async function openCardPage(company: string): Promise<Opened> {
  const payer = await findPayer(company);

  if (!payer) {
    return { status: "forbidden" };
  }

  const { organizationId } = payer;
  return toOpened(await pressBilling({ ask: "openTeamsPortal", organizationId }), organizationId);
}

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

  const { status } = await pressBilling({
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

/** Stripe's page of one invoice of a month. */
export type BillPage = { amountCents: number; isDue: boolean; url: string };

/** Every one of each month, since its lines can be on several: what's due first, and the oldest of it before that. */
export async function listBillPages(company: string): Promise<Map<string, BillPage[]>> {
  const payer = await findPayer(company);

  if (!payer) {
    return new Map();
  }

  const { organizationId } = payer;
  const { invoices } = await askBilling({ ask: "listInvoices", organizationId });

  const pages = invoices
    .toReversed()
    .flatMap(({ amountCents, periodIds, status, url }) =>
      url && status !== "void"
        ? periodIds.map((periodId) => ({ amountCents, isDue: status === "due", periodId, url }))
        : [],
    )
    .toSorted((a, b) => Number(b.isDue) - Number(a.isDue));

  return Map.groupBy(pages, ({ periodId }) => periodId);
}
