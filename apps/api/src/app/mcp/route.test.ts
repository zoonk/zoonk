import { randomUUID } from "node:crypto";
import {
  Client as CurrentClient,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { Client as EarlierClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport as EarlierTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { MCP_URL } from "@zoonk/auth/brand-access-contract";
import { BRAND_CAPABILITIES, listCapabilities } from "@zoonk/core/brands/capabilities/registry";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { connectedToolFixture } from "../../../../../packages/auth/src/_test-utils/brand-tools";
import { companyWorld } from "../../../../../packages/core/src/_test-utils/company-world";
import { startPaying } from "../../../../../packages/core/src/teams/_test-utils/paying-team";
import { makeTeamsWorld } from "../../../../../packages/core/src/teams/_test-utils/teams-world";
import { GET as getServerMetadata } from "../.well-known/oauth-authorization-server/[...issuer]/route";
import { GET as getResourceMetadata } from "../.well-known/oauth-protected-resource/[[...resource]]/route";
import { DELETE, GET, POST } from "./route";

vi.mock("@better-auth/cimd/node", async () => {
  const { fetchToolMetadata } =
    await import("../../../../../packages/auth/src/_test-utils/brand-tools");

  return { fetchClientMetadataResource: fetchToolMetadata };
});

vi.mock("@zoonk/ai/tasks/brands/check-brand-address", () => ({
  checkBrandAddress: () => Promise.resolve({ data: { verdict: "fits" } }),
}));

const HANDLERS = { DELETE, GET, POST };

/** The client's own requests, answered by the route as Next would run it. */
async function toRoute(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init);
  vi.mocked(headers).mockResolvedValue(request.headers);
  return HANDLERS[request.method as keyof typeof HANDLERS](request);
}

async function connectAs(input: Parameters<typeof connectedToolFixture>[0]) {
  const { accessToken } = await connectedToolFixture(input);
  const requestInit = { headers: { authorization: `Bearer ${accessToken}` } };
  return { fetch: toRoute, requestInit };
}

async function connected() {
  const site = await brandSiteFixture();
  const organizationId = site.organization.id;

  await subscriptionFixture({ plan: "company", referenceId: organizationId });

  return { options: await connectAs({ organizationId, user: site.owner }), site };
}

const CLIENT = { name: "a-tool", version: "1" };

type Options = Awaited<ReturnType<typeof connectAs>>;

async function currentClient(options: Options, opensLinks: boolean) {
  const client = new CurrentClient(CLIENT, {
    capabilities: opensLinks ? { elicitation: { url: {} } } : {},
    versionNegotiation: { mode: "auto" },
  });

  await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL), options));
  return client;
}

async function earlierClient(options: Options) {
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

/** What the tools that need something are asked with. A new one without its line is refused, and fails the test. */
type Asked = Record<string, Record<string, unknown>>;

async function askBrand() {
  const { courseId, lessonId, organizationId, otherChapterId, owner, problem } =
    await companyWorld();

  const follower = await userFixture();

  await db
    .insert(tables.brandPeople)
    .values({ consentedAt: new Date(), organizationId, userId: follower.id });

  return {
    asked: {
      ask_for_pictures: { pictures: ["The Invoices list, right after you press Send"] },
      check_changes: { fixes: rename(courseId).fixes },
      get_chapter_map: { chapterId: otherChapterId },
      get_course: { courseId },
      get_lesson: { lessonId },
      get_person: { personId: follower.id },
      get_problem: { problemId: problem.id },
      list_lesson_questions: { lessonId },
      prepare_monthly_limit: { limitCents: 7500 },
      prepare_page_address: { name: "learn-with-us" },
      prepare_page_language: { language: "es" },
      propose_changes: rename(courseId),
    } satisfies Asked,
    options: await connectAs({ organizationId, user: owner }),
  };
}

async function askTeam() {
  const world = await makeTeamsWorld({ hasOwnThings: true, isPaid: false });
  await startPaying(world);
  const { groupId, organizationId, people, refunds } = world;
  const { courseId, lessons, trainingId } = refunds;

  await db
    .update(tables.teamsCompanies)
    .set({ aiProposes: true })
    .where(eq(tables.teamsCompanies.organizationId, organizationId));

  const owner = foundRow(await db.query.users.findFirst({ where: { id: people.victor.userId } }));
  const lesson = { lessonId: lessons[0]?.id };

  return {
    asked: {
      ask_for_team: {
        give: {
          to: { groupIds: [groupId("Support")], kind: "teams" },
          what: { kind: "training", trainingId },
        },
        // PostgreSQL would refuse the request for the null character.
        reason: "Two refunds went wrong this month.\u0000",
        requestKey: randomUUID(),
      },
      check_changes: { fixes: rename(courseId).fixes },
      get_course: { courseId },
      get_lesson: lesson,
      get_training: { trainingId },
      list_lesson_questions: lesson,
      list_points: { trainingId },
      name_course: { requestId: randomUUID(), title: "Big refunds", words: "Ask a lead first." },
      propose_changes: rename(courseId),
      suggest_lesson_words: { ...lesson, requestKey: randomUUID(), said: {}, version: 1 },
    } satisfies Asked,
    options: await connectAs({ organizationId, user: { ...owner, password: "Testuser123!" } }),
  };
}

describe("the MCP server", () => {
  it.each([
    ["brands", askBrand],
    ["teams", askTeam],
  ] as const)(
    "lists every tool of %s, and each answers what it announced",
    async (product, ask) => {
      const { asked, options }: { asked: Asked; options: Options } = await ask();
      // It checks each answer against what the list said of it, and throws at one that isn't.
      const client = await earlierClient(options);
      const { tools } = await client.listTools();
      const names = tools.map(({ name }) => name);

      expect(names).toStrictEqual(listCapabilities(product).map(({ name }) => name));

      const callAll = (tried: readonly string[], input?: Record<string, unknown>) =>
        Promise.all(
          tried
            .filter((name) => names.includes(name))
            .map(async (name) => {
              const called = await client.callTool({ arguments: input ?? asked[name] ?? {}, name });
              const { isError, structuredContent } = CallToolResultSchema.parse(called);
              return { answer: structuredContent, isRefused: isError === true, name };
            }),
        );

      const suggested = await callAll(["ask_for_team", "propose_changes"]);
      const ids = Object.assign({}, ...suggested.map(({ answer }) => answer));
      const batch = { batchId: ids.batchId };
      const request = { requestId: ids.requestId };

      const later = [
        "get_changes",
        "undo_changes",
        "withdraw_changes",
        "get_request",
        "withdraw_request",
      ];

      const first = new Set([...suggested.map(({ name }) => name), ...later]);

      const answers = [
        ...suggested,
        ...(await callAll(names.filter((name) => !first.has(name)))),
        ...(await callAll(["get_changes", "undo_changes"], batch)),
        ...(await callAll(["get_request"], request)),
        ...(await callAll(["withdraw_request"], request)),
        ...(await callAll(["withdraw_changes"], batch)),
      ];

      expect(answers.map(({ name }) => name).toSorted()).toStrictEqual(names.toSorted());

      // Nothing was published, so nothing is there to undo, none of these lessons is on a drawing, and
      // no address of a picture or a typeface was sent.
      expect(answers.filter(({ isRefused }) => isRefused).map(({ name }) => name)).toStrictEqual(
        ["attach_picture", "attach_font", "suggest_lesson_words", "undo_changes"].filter((name) =>
          names.includes(name),
        ),
      );
    },
  );

  it.each([
    ["2026-07-28", (options: Options) => currentClient(options, false)],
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

    const batches = await db.query.contentFixes.findMany({
      columns: { batchId: true },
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

  it("ends a listen for changes to the tools at once, instead of holding it open until it times out", async () => {
    const { options } = await connected();
    const client = await currentClient(options, false);
    const { closed, honoredFilter } = await client.listen({ toolsListChanged: true });

    expect(honoredFilter).toStrictEqual({});
    await expect(closed).resolves.toBe("graceful");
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
