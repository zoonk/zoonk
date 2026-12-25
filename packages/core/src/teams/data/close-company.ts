import "server-only";
import { foundRow, matching, tables } from "@zoonk/db";
import { z } from "zod";
import { pressBilling } from "../../brands/billing/ask-billing";
import { findCard } from "../../contracts/card";
import { isAhead, isRunning } from "../../contracts/contract";
import { readContracts } from "../../contracts/read-contracts";
import { readPlans } from "../../contracts/read-plans";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { changeTeams, runTeamsCapability } from "../access/run-teams-capability";
import { type TeamsAnswer, refuse } from "../access/teams-answer";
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

/** Everything can still be read and taken, and nothing new starts. `closeCompany` ends a card's plan first. */
const markClosed = defineTeamsChange({
  input: z.strictObject({}),
  name: "markClosed",
  needs: "owns",
  output: z.object({}),
  reach: "company",
  run: async ({ actor, db: client, now, tx }) => {
    const { organizationId } = actor;

    const plans = await readPlans({
      db: tx,
      now,
      organizationIds: [organizationId],
      product: "teams",
    });

    // A card that ended has the rest of today, and one that didn't would go on asking for money.
    if (plans.contracts.some((one) => isRunning(one)) || findCard(plans.cards)?.endedAt === null) {
      return refuse("contract");
    }

    await client
      .update(tables.teamsCompanies)
      .set({ closedAt: now })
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
  run: async ({ db: client }) => {
    await client.update(tables.teamsCompanies).set({ closedAt: null });
    return { after: null, before: null, output: {} };
  },
  tool: false,
});

/** The card's plan ends today, and its last bill is for the days so far. */
export async function closeCompany(company: string): Promise<TeamsAnswer<object>> {
  const answer = await runTeamsCapability({ capability: authorizePayer, company, sent: {} });

  if (answer.status !== "ready") {
    return answer;
  }

  const { organizationId } = authorizePayer.output.parse(answer.data);
  const organizationIds = [organizationId];
  const contracts = await readContracts({ now: new Date(), organizationIds, product: "teams" });

  // Before the card, so nobody loses it to a company that stays open. One that starts later would open a bill.
  if (contracts.some((contract) => isAhead(contract))) {
    return { reason: "contract", status: "refused" };
  }

  await pressBilling({ ask: "endTeamsCard", organizationId });
  return changeTeams(markClosed, { company, input: {} });
}
