import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { PASSKEY_REGISTRATION_ORIGIN } from "@zoonk/auth/passkeys/relying-party";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import { type PasskeyHold, passPasskeyGate } from "../../approvals/passkey-gate";
import { type CompanyRefusal } from "../../companies/company-caller";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { findCompanyId } from "../access/find-company";
import { runTeamsCapability } from "../access/run-teams-capability";
import { getTeamsActor, holdsNeed } from "../access/teams-actor";

/** What the company lets its own AI do. */
export const seeOwnAi = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeOwnAi",
  needs: "writes",
  output: z.object({
    canAllowNames: z.boolean(),
    canChange: z.boolean(),
    /** The AI this person connected to the company, the one used last. */
    connected: z.string().nullable(),
    proposes: z.boolean(),
    seesNames: z.boolean(),
  }),
  reach: "company",
  run: async ({ actor, db, now }) => {
    const [{ aiProposes, aiSeesNames }, used] = await Promise.all([
      db.teamsCompany.findFirstOrThrow(),
      prisma.oauthRefreshToken.findFirst({
        include: { client: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        where: {
          expiresAt: { gt: now },
          referenceId: actor.organizationId,
          revoked: null,
          userId: actor.userId,
        },
      }),
    ]);

    return {
      canAllowNames: holdsNeed(actor, "owns"),
      canChange: holdsNeed(actor, "runs"),
      connected: used && (used.client.name ?? used.clientId),
      proposes: aiProposes,
      seesNames: aiSeesNames,
    };
  },
  tool: false,
});

/** Lets the AI of whoever writes suggest things. A person still approves each one with a passkey. */
export const letAiPropose = defineTeamsChange({
  input: z.strictObject({ allowed: z.boolean() }),
  name: "letAiPropose",
  needs: "runs",
  output: z.object({ proposes: z.boolean() }),
  reach: "company",
  run: async ({ db }, { allowed }) => {
    const { aiProposes } = await db.teamsCompany.findFirstOrThrow();
    await db.teamsCompany.updateMany({ data: { aiProposes: allowed }, where: {} });

    return {
      after: { proposes: allowed },
      before: { proposes: aiProposes },
      output: { proposes: allowed },
    };
  },
  tool: false,
});

/** Stops telling any AI who somebody is, from its next request. */
export const hideNamesFromAi = defineTeamsChange({
  input: z.strictObject({}),
  name: "hideNamesFromAi",
  needs: "owns",
  output: z.object({ seesNames: z.boolean() }),
  reach: "company",
  run: async ({ db }) => {
    await db.teamsCompany.updateMany({ data: { aiSeesNames: false }, where: {} });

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
  run: async ({ db }) => {
    await db.teamsCompany.updateMany({ data: { aiSeesNames: true }, where: {} });

    return {
      after: { seesNames: true },
      before: { seesNames: false },
      output: { seesNames: true },
    };
  },
  tool: false,
});

/**
 * Lets the company's AI be told who somebody is. The names then reach whoever makes that AI, so an owner says yes
 * with a passkey of their own. Without `approval` it answers what to sign.
 */
export async function showNamesToAi({
  approval,
  company,
}: {
  approval?: PasskeyAssertion;
  company: string;
}): Promise<CompanyRefusal | PasskeyHold | { status: "shown" }> {
  const organizationId = await findCompanyId(prisma, company);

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
