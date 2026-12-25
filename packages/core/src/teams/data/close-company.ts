import "server-only";
import { foundRow, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { z } from "zod";
import { askBilling } from "../../brands/billing/ask-billing";
import { findCard } from "../../contracts/card";
import { isAhead } from "../../contracts/contract";
import { lockPlanDays } from "../../contracts/held-plans";
import { readContracts } from "../../contracts/read-contracts";
import { readPlans } from "../../contracts/read-plans";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { changeTeams, runTeamsCapability } from "../access/run-teams-capability";
import { type TeamsAnswer, refuse } from "../access/teams-answer";
import { addClosing } from "../money/_utils/teams-bill-settings";
import { authorizePayer } from "../money/change-plan";

export const seeClosing = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeClosing",
  needs: "runs",
  output: z.object({ closedAt: z.date().nullable(), paysByCard: z.boolean() }),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client, now }) => {
    const [{ closedAt }, { cards }] = await Promise.all([
      client.query.teamsCompanies.findFirst().then(foundRow),
      readPlans({ now, organizationIds: [organizationId], product: "teams" }),
    ]);

    return { closedAt, paysByCard: findCard(cards)?.endedAt === null };
  },
  tool: false,
});

/**
 * Everything can still be read and taken, and nothing new starts. It ends every plan by card at this moment, and
 * `openAgain` erases nothing: what a card had is over, whatever Stripe hears and when.
 */
const markClosed = defineTeamsChange({
  input: z.strictObject({}),
  name: "markClosed",
  needs: "owns",
  output: z.object({}),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client, now, tx }) => {
    // One our team is giving it now is seen here, or sees that it closed.
    await lockPlanDays(tx, { headId: organizationId, product: "teams" });

    const contracts = await readContracts({
      db: tx,
      now,
      organizationIds: [organizationId],
      product: "teams",
    });

    if (contracts.some((contract) => isAhead(contract))) {
      return refuse("contract");
    }

    await client
      .update(tables.teamsCompanies)
      .set({ closedAt: now, closings: addClosing(now) })
      .where(matching.teamsCompanies({ closedAt: { isNull: true } }));

    return { after: null, before: null, output: {} };
  },
  tool: false,
});

export const openAgain = defineTeamsChange({
  input: z.strictObject({}),
  name: "openAgain",
  needs: "owns",
  output: z.object({}),
  reach: "company",
  run: async ({ db: client, now }) => {
    await client
      .update(tables.teamsCompanies)
      .set({ closedAt: null, closings: addClosing(now) })
      .where(matching.teamsCompanies({ closedAt: { isNotNull: true } }));

    return { after: null, before: null, output: {} };
  },
  tool: false,
});

/**
 * The card's plan ends now, and its last bill is for the days so far. Stripe hears at once, or from our hourly job when
 * it doesn't answer: it's closed already.
 */
export async function closeCompany(company: string): Promise<TeamsAnswer<object>> {
  const answer = await runTeamsCapability({ capability: authorizePayer, company, sent: {} });

  if (answer.status !== "ready") {
    return answer;
  }

  const closed = await changeTeams(markClosed, { company, input: {} });

  if (closed.status === "ready") {
    const { organizationId } = authorizePayer.output.parse(answer.data);
    const { error } = await safeAsync(() => askBilling({ ask: "reconcile", organizationId }));

    if (error) {
      reportFailure("A company closed and its card hasn't ended in Stripe yet", {
        error,
        key: organizationId,
      });
    }
  }

  return closed;
}
