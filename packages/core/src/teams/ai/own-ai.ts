import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { PASSKEY_REGISTRATION_ORIGIN } from "@zoonk/auth/passkeys/relying-party";
import { db, desc, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { type PasskeyHold, passPasskeyGate } from "../../approvals/passkey-gate";
import { type CompanyRefusal } from "../../companies/company-caller";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { findCompanyId } from "../access/find-company";
import { runTeamsCapability } from "../access/run-teams-capability";
import { getTeamsActor, holdsNeed } from "../access/teams-actor";

export const seeOwnAi = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeOwnAi",
  needs: "writes",
  output: z.object({
    canAllowNames: z.boolean(),
    canChange: z.boolean(),
    connected: z.string().nullable(),
    proposes: z.boolean(),
    seesNames: z.boolean(),
  }),
  reach: "company",
  run: async ({ actor, db: database, now }) => {
    const [{ aiProposes, aiSeesNames }, used] = await Promise.all([
      database.query.teamsCompanies.findFirst().then(foundRow),
      db.query.oauthRefreshTokens.findFirst({
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: {
          expiresAt: { gt: now },
          referenceId: actor.organizationId,
          revoked: { isNull: true },
          userId: actor.userId,
        },
        with: { client: { columns: { name: true } } },
      }),
    ]);

    return {
      canAllowNames: holdsNeed(actor, "owns"),
      canChange: holdsNeed(actor, "runs"),
      connected: used ? (used.client.name ?? used.clientId) : null,
      proposes: aiProposes,
      seesNames: aiSeesNames,
    };
  },
  tool: false,
});

export const letAiPropose = defineTeamsChange({
  input: z.strictObject({ allowed: z.boolean() }),
  name: "letAiPropose",
  needs: "runs",
  output: z.object({ proposes: z.boolean() }),
  reach: "company",
  run: async ({ db: database }, { allowed }) => {
    const { aiProposes } = foundRow(await database.query.teamsCompanies.findFirst());
    await database.update(tables.teamsCompanies).set({ aiProposes: allowed });

    return {
      after: { proposes: allowed },
      before: { proposes: aiProposes },
      output: { proposes: allowed },
    };
  },
  tool: false,
});

export const hideNamesFromAi = defineTeamsChange({
  input: z.strictObject({}),
  name: "hideNamesFromAi",
  needs: "owns",
  output: z.object({ seesNames: z.boolean() }),
  reach: "company",
  run: async ({ db: database }) => {
    await database.update(tables.teamsCompanies).set({ aiSeesNames: false });

    return {
      after: { seesNames: false },
      before: { seesNames: true },
      output: { seesNames: false },
    };
  },
  tool: false,
});

/** Only `showNamesToAi` runs it, once an owner's own passkey said yes. */
const showNames = defineTeamsChange({
  input: z.strictObject({}),
  name: "showNamesToAi",
  needs: "owns",
  output: z.object({ seesNames: z.boolean() }),
  reach: "company",
  run: async ({ db: database }) => {
    await database.update(tables.teamsCompanies).set({ aiSeesNames: true });

    return {
      after: { seesNames: true },
      before: { seesNames: false },
      output: { seesNames: true },
    };
  },
  tool: false,
});

/**
 * The names reach whoever makes that AI, so an owner says yes with a passkey of their own. Without `approval`
 * it answers what to sign.
 */
export async function showNamesToAi({
  approval,
  company,
}: {
  approval?: PasskeyAssertion;
  company: string;
}): Promise<CompanyRefusal | PasskeyHold | { status: "shown" }> {
  const organizationId = await findCompanyId(db, company);

  if (!organizationId) {
    return { status: "notFound" };
  }

  const actor = await getTeamsActor({ organizationId });

  if (actor.status !== "ready") {
    return actor;
  }

  if (!holdsNeed(actor, "owns")) {
    return { status: "forbidden" };
  }

  const gate = await passPasskeyGate({
    approval,
    identifier: `teams-ai-names:${organizationId}:${actor.userId}`,
    origin: PASSKEY_REGISTRATION_ORIGIN,
    userId: actor.userId,
  });

  if (gate.status !== "approved") {
    return gate;
  }

  const { status } = await runTeamsCapability({ capability: showNames, company, sent: {} });
  return { status: status === "ready" ? "shown" : "forbidden" };
}
