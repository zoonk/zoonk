import { BRAND_PROPOSE_SCOPE, BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { TEAMS_CASES } from "../_test-utils/capability-cases";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runTeamsCapability } from "../access/run-teams-capability";
import { TEAMS_CAPABILITIES } from "../capabilities";

const verifyToken = vi.hoisted(() => vi.fn());
vi.mock("@zoonk/auth", () => ({ auth: { api: { verifyBrandAccessToken: verifyToken } } }));

const READS = TEAMS_CAPABILITIES.filter(({ kind, tool }) => kind === "read" && tool);

/** Everything the AI its owner connected can read, as text. */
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
    const people = await prisma.teamsPerson.findMany({ where: { organizationId } });
    const theirs = people.flatMap(({ email, name }) => (email ? [email, name] : [name]));
    const said = (answers: string) => theirs.filter((words) => answers.includes(words));

    const closed = await askAsTheirAi(world);
    await prisma.teamsCompany.update({ data: { aiSeesNames: true }, where: { organizationId } });
    const open = await askAsTheirAi(world);

    expect(READS.length).toBeGreaterThan(10);
    expect(said(closed)).toStrictEqual([]);
    expect(said(open)).not.toStrictEqual([]);
  });
});
