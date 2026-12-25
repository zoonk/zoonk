import { randomUUID } from "node:crypto";
import {
  Client as CurrentClient,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { Client as EarlierClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport as EarlierTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { MCP_URL } from "@zoonk/auth/brand-access-contract";
import { BRAND_CAPABILITIES, listCapabilities } from "@zoonk/core/brands/capabilities/registry";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { connectedToolFixture } from "../../../../../packages/auth/src/_test-utils/brand-tools";
import { teamCompanyFixture } from "../../_test-utils/team-company";
import { GET as getServerMetadata } from "../.well-known/oauth-authorization-server/[...issuer]/route";
import { GET as getResourceMetadata } from "../.well-known/oauth-protected-resource/[[...resource]]/route";
import { DELETE, GET, POST } from "./route";

vi.mock("@better-auth/cimd/node", async () => {
  const { fetchToolMetadata } =
    await import("../../../../../packages/auth/src/_test-utils/brand-tools");

  return { fetchClientMetadataResource: fetchToolMetadata };
});

const HANDLERS = { DELETE, GET, POST };

/** The client's own requests, answered by the route as Next would run it. */
async function toRoute(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init);
  vi.mocked(headers).mockResolvedValue(request.headers);
  return HANDLERS[request.method as keyof typeof HANDLERS](request);
}

async function connected() {
  const site = await brandSiteFixture();
  const organizationId = site.organization.id;

  await prisma.subscription.create({
    data: { plan: "company", referenceId: organizationId, status: "active" },
  });

  const { accessToken } = await connectedToolFixture({ organizationId, user: site.owner });
  const requestInit = { headers: { authorization: `Bearer ${accessToken}` } };
  return { options: { fetch: toRoute, requestInit }, site };
}

const CLIENT = { name: "a-tool", version: "1" };

async function currentClient(
  options: Awaited<ReturnType<typeof connected>>["options"],
  opensLinks: boolean,
) {
  const client = new CurrentClient(CLIENT, {
    capabilities: opensLinks ? { elicitation: { url: {} } } : {},
    versionNegotiation: { mode: "auto" },
  });

  await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL), options));
  return client;
}

async function earlierClient(options: Awaited<ReturnType<typeof connected>>["options"]) {
  const client = new EarlierClient(CLIENT);
  await client.connect(new EarlierTransport(new URL(MCP_URL), options));
  return client;
}

function rename(courseId: string) {
  return {
    fixes: [{ changes: [{ id: courseId, model: "Course", set: { title: "Get paid sooner" } }] }],
    requestKey: randomUUID(),
  };
}

function textOf(result: unknown): string {
  const content = isJsonObject(result) && Array.isArray(result.content) ? result.content : [];
  return content.map((part) => String(isJsonObject(part) && getString(part, "text"))).join("\n");
}

describe("the MCP server", () => {
  it.each([
    [
      "2026-07-28",
      (options: Awaited<ReturnType<typeof connected>>["options"]) => currentClient(options, false),
    ],
    ["the version before it", earlierClient],
  ])("serves every tool in %s, honest about what each does", async (_version, connect) => {
    const { options, site } = await connected();
    const client = await connect(options);
    const { tools } = await client.listTools();

    expect(
      tools.map(({ annotations, name }) => ({
        changes: annotations?.readOnlyHint === false,
        destroys: annotations?.destructiveHint,
        name,
      })),
    ).toStrictEqual(
      BRAND_CAPABILITIES.filter(({ products }) => products.includes("brands")).map(
        ({ effect, name }) => ({
          changes: effect === "propose",
          destroys: name === "withdraw_changes",
          name,
        }),
      ),
    );

    expect(tools.filter(({ inputSchema }) => inputSchema.type !== "object")).toStrictEqual([]);

    await expect(client.callTool({ arguments: {}, name: "get_company" })).resolves.toMatchObject({
      structuredContent: { id: site.organization.id, name: site.organization.name },
    });

    const proposed = await client.callTool({
      arguments: rename(site.answer.course.id),
      name: "propose_changes",
    });

    expect(textOf(proposed)).toMatch(/Nothing changed yet\. .*\/approve\/changes\//u);

    const missing = await client.callTool({
      arguments: { courseId: randomUUID() },
      name: "get_course",
    });

    expect(missing).toMatchObject({ isError: true });
    expect(textOf(missing)).toBe("Nothing of yours has that id.");
  });

  it("serves a company in Teams its own tools, dates included", async () => {
    const user = await userFixture();
    const { organizationId } = await teamCompanyFixture(user);
    const { accessToken } = await connectedToolFixture({ organizationId, user });
    const requestInit = { headers: { authorization: `Bearer ${accessToken}` } };
    const client = await currentClient({ fetch: toRoute, requestInit }, false);
    const { tools } = await client.listTools();

    expect(tools.map(({ name }) => name)).toStrictEqual(
      listCapabilities("teams").map(({ name }) => name),
    );

    await expect(client.callTool({ arguments: {}, name: "get_results" })).resolves.toMatchObject({
      structuredContent: { today: expect.any(String) },
    });
  });

  it("asks a client that can open links to open the approval page, and stores the changes once", async () => {
    const { options, site } = await connected();
    const client = await currentClient(options, true);
    const opened: unknown[] = [];

    client.setRequestHandler("elicitation/create", (request) => {
      opened.push(request.params);
      return { action: "accept" };
    });

    const { requestKey: _requestKey, ...withoutKey } = rename(site.answer.course.id);
    const proposed = await client.callTool({ arguments: withoutKey, name: "propose_changes" });

    const batches = await prisma.contentFix.findMany({
      select: { batchId: true },
      where: { organizationId: site.organization.id },
    });

    expect(batches).toHaveLength(1);

    expect(opened).toMatchObject([
      { mode: "url", url: expect.stringContaining(`/approve/changes/${batches[0]?.batchId}`) },
    ]);

    expect(proposed).toMatchObject({
      structuredContent: { batchId: batches[0]?.batchId, published: false },
    });
  });

  it("sends a tool with no token to our sign-in, which offers only what tools may ask for", async () => {
    const refused = await toRoute(MCP_URL, { body: "{}", method: "POST" });

    expect(refused.status).toBe(401);

    const metadataUrl = /resource_metadata="(?<url>[^"]+)"/u.exec(
      refused.headers.get("www-authenticate") ?? "",
    )?.groups?.url;

    const { origin, pathname } = new URL(MCP_URL);

    expect(metadataUrl).toBe(`${origin}/.well-known/oauth-protected-resource${pathname}`);

    const resource = await getResourceMetadata().json();

    expect(resource).toMatchObject({ resource: MCP_URL });

    const [issuer] = resource.authorization_servers as string[];
    const server = await getServerMetadata(new Request(String(issuer)));

    await expect(server.json()).resolves.toMatchObject({
      client_id_metadata_document_supported: true,
      code_challenge_methods_supported: ["S256"],
      scopes_supported: ["brand:read", "brand:propose", "offline_access"],
      token_endpoint_auth_methods_supported: expect.arrayContaining(["none", "private_key_jwt"]),
    });
  });
});
