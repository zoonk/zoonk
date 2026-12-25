import { randomUUID } from "node:crypto";
import { BRAND_PROPOSE_SCOPE, BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { TEAMS_CAPABILITIES } from "../_test-utils/capabilities";
import { TEAMS_CASES } from "../_test-utils/capability-cases";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runTeamsCapability } from "../access/run-teams-capability";
import { seeOwnAi, showNamesToAi } from "./own-ai";

const verifyToken = vi.hoisted(() => vi.fn());
vi.mock("@zoonk/auth", () => ({ auth: { api: { verifyBrandAccessToken: verifyToken } } }));

const READS = TEAMS_CAPABILITIES.filter(({ kind, tool }) => kind === "read" && tool);

async function askAsTheirAi({ organizationId, people, ...world }: TeamsWorld): Promise<string> {
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: "Bearer their-ai" }));

  verifyToken.mockResolvedValue({
    clientId: "their-ai",
    organizationId,
    scopes: [BRAND_READ_SCOPE, BRAND_PROPOSE_SCOPE],
    userId: people.victor.userId,
  });

  const answers = await Promise.all(
    READS.map(async (capability) => {
      const sent = TEAMS_CASES[capability.name]?.input({ organizationId, people, ...world });
      const answer = await runTeamsCapability({ capability, company: organizationId, sent });
      return [capability.name, answer.status, "data" in answer ? answer.data : null];
    }),
  );

  expect(answers.map(([, status]) => status)).toStrictEqual(READS.map(() => "ready"));

  return JSON.stringify(answers);
}

describe("a company's own AI", () => {
  it("reads nobody's name or email until its owner lets names out", async () => {
    const world = await makeTeamsWorld({ hasOwnThings: true });
    const { organizationId } = world;
    const people = await db.query.teamsPeople.findMany({ where: { organizationId } });
    const theirs = people.flatMap(({ email, name }) => (email ? [email, name] : [name]));
    const said = (answers: string) => theirs.filter((words) => answers.includes(words));

    const closed = await askAsTheirAi(world);

    await db
      .update(tables.teamsCompanies)
      .set({ aiSeesNames: true })
      .where(eq(tables.teamsCompanies.organizationId, organizationId));

    const open = await askAsTheirAi(world);

    expect(READS.length).toBeGreaterThan(10);
    expect(said(closed)).toStrictEqual([]);
    expect(said(open)).not.toStrictEqual([]);
  });

  it("is connected only for whoever connected it, until they end it", async () => {
    const world = await makeTeamsWorld();
    const clientId = randomUUID();
    const see = (as: "maya" | "victor") => get(world, { as, capability: seeOwnAi });

    await db.insert(tables.oauthClients).values({ clientId, name: "Claude", redirectUris: [] });

    await db
      .insert(tables.oauthRefreshTokens)
      .values({
        clientId,
        expiresAt: new Date(Date.now() + MS_PER_DAY),
        referenceId: world.organizationId,
        token: randomUUID(),
        userId: world.people.maya.userId ?? "",
      });

    await expect(see("maya")).resolves.toMatchObject({ connected: "Claude" });
    await expect(see("victor")).resolves.toMatchObject({ connected: null });

    await db
      .update(tables.oauthRefreshTokens)
      .set({ revoked: new Date() })
      .where(eq(tables.oauthRefreshTokens.clientId, clientId));

    await expect(see("maya")).resolves.toMatchObject({ connected: null });
  });

  it("is told names only by an owner, with a passkey of their own", async () => {
    const world = await makeTeamsWorld();
    const company = world.address;

    const answers = await Promise.all(
      (["nina", "leo", "writer", "maya", "former"] as const).map((persona) =>
        world.as(persona, () => showNamesToAi({ company })),
      ),
    );

    expect(answers.map(({ status }) => status)).toStrictEqual([
      "forbidden",
      "forbidden",
      "forbidden",
      "forbidden",
      "notFound",
    ]);

    await expect(world.as("victor", () => showNamesToAi({ company }))).resolves.toMatchObject({
      status: "needsPasskey",
    });

    await expect(world.db.query.teamsCompanies.findFirst().then(foundRow)).resolves.toMatchObject({
      aiSeesNames: false,
    });
  });
});
