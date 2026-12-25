import { describeRefusal } from "@/lib/brand-tools/refusals";
import {
  CLIENT_CAPABILITIES_META_KEY,
  type McpServer,
  type ServerContext,
  inputRequired,
} from "@modelcontextprotocol/server";
import { MCP_URL } from "@zoonk/auth/brand-access-contract";
import { checkToolToken } from "@zoonk/core/brands/capabilities/check-tool-token";
import { type BrandCapability } from "@zoonk/core/brands/capabilities/define-capability";
import { BRAND_CAPABILITIES, listCapabilities } from "@zoonk/core/brands/capabilities/registry";
import { runBrandCapability } from "@zoonk/core/brands/capabilities/run-capability";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { reportFailure } from "@zoonk/utils/logger";
import { API_URL } from "@zoonk/utils/url";
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";
import { BRANDS_INSTRUCTIONS, TEAMS_INSTRUCTIONS } from "./instructions";

const SERVER_VERSION = "1.0.0";

const STATUS_TOOLS = { batchId: "get_changes", requestId: "get_request" } as const;

type ProposedId = keyof typeof STATUS_TOOLS;
type Proposed = { approveAt: string; id: string; key: ProposedId };

function readProposed(data: unknown): Proposed | null {
  if (!isJsonObject(data) || typeof data.approveAt !== "string") {
    return null;
  }

  const { approveAt, batchId, done, published, requestId } = data;

  if (published === false && typeof batchId === "string") {
    return { approveAt, id: batchId, key: "batchId" };
  }

  return done === false && typeof requestId === "string"
    ? { approveAt, id: requestId, key: "requestId" }
    : null;
}

const opensLinksSchema = z.object({
  [CLIENT_CAPABILITIES_META_KEY]: z.object({ elicitation: z.object({ url: z.looseObject({}) }) }),
});

function canOpenLinks({ mcpReq }: ServerContext): boolean {
  return opensLinksSchema.safeParse(mcpReq.envelope).success;
}

function answer(data: unknown) {
  const proposed = readProposed(data);

  return {
    content: [
      ...(proposed
        ? [
            {
              text: `Nothing changed yet. A person reads and approves it at ${proposed.approveAt}`,
              type: "text" as const,
            },
          ]
        : []),
      { text: JSON.stringify(data), type: "text" as const },
    ],
    structuredContent: isJsonObject(data) ? data : {},
  };
}

function toRequestState({ id, key }: Pick<Proposed, "id" | "key">): string {
  return `proposed:${key}:${id}`;
}

function readRequestState(state: string | undefined): Pick<Proposed, "id" | "key"> | null {
  const [kind, key, id] = state?.split(":") ?? [];

  return kind === "proposed" && id && (key === "batchId" || key === "requestId")
    ? { id, key }
    : null;
}

/**
 * A client that can open links asks its person to open the approval page, then sends the same call
 * again. That second call answers with what the first one stored. The state is only an id the
 * person's own token still has to be allowed to read.
 */
async function answerOpenedLink({ id, key }: Pick<Proposed, "id" | "key">) {
  const status = BRAND_CAPABILITIES.find(({ name }) => name === STATUS_TOOLS[key]);

  const result = status && (await runBrandCapability({ capability: status, input: { [key]: id } }));

  const approveAt =
    result?.status === "ok" && isJsonObject(result.data) ? result.data.approveAt : null;

  if (typeof approveAt !== "string") {
    return null;
  }

  return key === "batchId"
    ? { approveAt, batchId: id, published: false }
    : { approveAt, done: false, requestId: id };
}

function refuse(message: string) {
  return { content: [{ text: message, type: "text" as const }], isError: true };
}

async function callTool(capability: BrandCapability, input: unknown, ctx: ServerContext) {
  const opened = readRequestState(ctx.mcpReq.requestState<string>());

  if (capability.effect === "propose" && opened) {
    const stored = await answerOpenedLink(opened);

    if (stored) {
      return answer(stored);
    }
  }

  const { data: result, error } = await safeAsync(() => runBrandCapability({ capability, input }));

  // The server library would answer with the error's own words.
  if (error) {
    reportFailure("Company tool failed", { error, key: capability.name });
    return refuse("Something went wrong on our side. Try again in a moment.");
  }

  if (result.status !== "ok") {
    return refuse(describeRefusal(result).message);
  }

  const proposed = readProposed(result.data);

  return proposed && canOpenLinks(ctx)
    ? inputRequired({
        inputRequests: {
          approve: inputRequired.elicitUrl({
            message: "Read it and approve it with your passkey.",
            url: proposed.approveAt,
          }),
        },
        requestState: toRequestState(proposed),
      })
    : answer(result.data);
}

/** A date leaves as text, and JSON Schema has no type for one, so listing any tool that answers with one failed. */
function describeAnswer(output: z.ZodType) {
  const standard = output["~standard"];

  const libraryOptions: z.core.ToJSONSchemaParams = {
    override: ({ jsonSchema, zodSchema }) => {
      if (zodSchema instanceof z.ZodDate) {
        Object.assign(jsonSchema, { format: "date-time", type: "string" });
      }
    },
    unrepresentable: "any",
  };

  return {
    "~standard": {
      ...standard,
      jsonSchema: {
        ...standard.jsonSchema,
        output: (asked: Parameters<typeof standard.jsonSchema.output>[0]) =>
          standard.jsonSchema.output({ ...asked, libraryOptions }),
      },
    },
  };
}

function registerTools(server: McpServer, capabilities: readonly BrandCapability[]) {
  for (const capability of capabilities) {
    const { description, destructive, effect, input, name, output, title } = capability;

    server.registerTool(
      name,
      {
        annotations: {
          destructiveHint: destructive,
          idempotentHint: effect === "read",
          openWorldHint: false,
          readOnlyHint: effect === "read",
          title,
        },
        description,
        inputSchema: input,
        outputSchema: describeAnswer(output),
        title,
      },
      (sent, ctx) => callTool(capability, sent, ctx),
    );
  }
}

function createHandler(capabilities: readonly BrandCapability[], instructions: string) {
  return createMcpHandler((server) => registerTools(server, capabilities), {
    instructions,
    serverInfo: { name: "zoonk", version: SERVER_VERSION },
  });
}

/** An AI is shown only what the company its person picked is for, so it never tries the other's. */
const HANDLERS = {
  brands: createHandler(listCapabilities("brands"), BRANDS_INSTRUCTIONS),
  teams: createHandler(listCapabilities("teams"), TEAMS_INSTRUCTIONS),
} as const;

const EVERYTHING = createHandler(
  BRAND_CAPABILITIES,
  `${BRANDS_INSTRUCTIONS}\n\n${TEAMS_INSTRUCTIONS}`,
);

function readProduct(extra: unknown): keyof typeof HANDLERS | null {
  const product = isJsonObject(extra) ? extra.product : null;
  return product === "brands" || product === "teams" ? product : null;
}

const authorized = withMcpAuth(
  (request) => {
    const product = readProduct(request.auth?.extra);
    return (product ? HANDLERS[product] : EVERYTHING)(request);
  },
  async (_request, token) => {
    const tool = token ? await checkToolToken() : null;

    if (!tool || !token) {
      return;
    }

    const { clientId, product, scopes } = tool;
    return { clientId, extra: { product }, scopes, token };
  },
  {
    required: true,
    resourceMetadataPath: `/.well-known/oauth-protected-resource${new URL(MCP_URL).pathname}`,
    resourceUrl: API_URL,
  },
);

export { authorized as DELETE, authorized as GET, authorized as POST };
