import { BRANDS_CLI_CLIENT_ID } from "@zoonk/auth/brand-access-contract";
import { db, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it, vi } from "vitest";
import { TOOL_CLIENT_ID, refreshTool } from "../../../../auth/src/_test-utils/brand-tools";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { connectTool, logInCommandLine, sendNoToken } from "../../_test-utils/brand-tool";
import { endBrandConnection } from "./end-connection";
import { listBrandConnections } from "./list-connections";

vi.mock("@better-auth/cimd/node", async () => {
  const { fetchToolMetadata } = await import("../../../../auth/src/_test-utils/brand-tools");
  return { fetchClientMetadataResource: fetchToolMetadata };
});

type User = Parameters<typeof signInAs>[0];

async function team() {
  const { organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;
  const { user: teammate } = await brandMemberFixture({ organizationId, role: "member" });
  return { organizationId, owner, teammate };
}

async function browseAs(user: User) {
  sendNoToken();
  await signInAs(user);
}

async function listedFor(user: User, organizationId: string) {
  await browseAs(user);
  const listed = await listBrandConnections({ organizationId });

  return listed.status === "ready"
    ? listed.connections.map(({ canEnd, clientId, person }) => [clientId, person.id, canEnd])
    : listed.status;
}

describe("a company's connected tools", () => {
  it("shows the team which tools reach it, and lets only their people and admins end them", async () => {
    const [{ organizationId, owner, teammate }, other] = await Promise.all([team(), team()]);

    await db
      .insert(tables.members)
      .values({ organizationId: other.organizationId, role: "member", userId: owner.id });

    const tool = await connectTool({ organizationId, user: owner });
    await connectTool({ organizationId: other.organizationId, user: owner });

    await expect(listedFor(teammate, organizationId)).resolves.toStrictEqual([
      [TOOL_CLIENT_ID, owner.id, false],
    ]);

    const end = { clientId: TOOL_CLIENT_ID, organizationId, userId: owner.id };

    await expect(endBrandConnection(end)).resolves.toStrictEqual({ status: "forbidden" });

    await browseAs(owner);

    await expect(endBrandConnection(end)).resolves.toStrictEqual({ status: "ended" });
    await expect(refreshTool(tool)).rejects.toMatchObject({ body: { error: "invalid_grant" } });
    await expect(listedFor(owner, organizationId)).resolves.toStrictEqual([]);

    await expect(listedFor(owner, other.organizationId)).resolves.toStrictEqual([
      [TOOL_CLIENT_ID, owner.id, true],
    ]);
  });

  it("leaves a teammate's command line to them, since it works for their other companies", async () => {
    const { organizationId, owner, teammate } = await team();
    await logInCommandLine(teammate);

    await expect(listedFor(owner, organizationId)).resolves.toStrictEqual([
      [BRANDS_CLI_CLIENT_ID, teammate.id, false],
    ]);

    const end = { clientId: BRANDS_CLI_CLIENT_ID, organizationId, userId: teammate.id };

    await expect(endBrandConnection(end)).resolves.toStrictEqual({ status: "forbidden" });

    await browseAs(teammate);

    await expect(endBrandConnection(end)).resolves.toStrictEqual({ status: "ended" });
    await expect(listedFor(teammate, organizationId)).resolves.toStrictEqual([]);
  });
});
