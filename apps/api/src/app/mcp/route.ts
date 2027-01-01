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
import { BRAND_CAPABILITIES } from "@zoonk/core/brands/capabilities/registry";
import { runBrandCapability } from "@zoonk/core/brands/capabilities/run-capability";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { reportFailure } from "@zoonk/utils/logger";
import { API_URL } from "@zoonk/utils/url";
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";
import { MCP_INSTRUCTIONS } from "./instructions";

const SERVER_VERSION = "1.0.0";

type Proposed = { approveAt: string; batchId: string };

function readProposed(data: unknown): Proposed | null {
  return isJsonObject(data) &&
    data.published === false &&
    typeof data.approveAt === "string" &&
    typeof data.batchId === "string"
    ? { approveAt: data.approveAt, batchId: data.batchId }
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
              text: `Nothing changed yet. An admin reads and approves it at ${proposed.approveAt}`,
              type: "text" as const,
            },
          ]
        : []),
      { text: JSON.stringify(data), type: "text" as const },
    ],
    structuredContent: isJsonObject(data) ? data : {},
  };
}

function toRequestState(batchId: string): string {
  return `proposed:${batchId}`;
}

/**
 * A client that can open links asks its person to open the approval page, then sends the same call
 * again. That second call answers with what the first one stored. The state is only an id the
 * person's own token still has to be allowed to read.
 */
async function answerOpenedLink(ctx: ServerContext, batchId: string) {
  const status = BRAND_CAPABILITIES.find(({ name }) => name === "get_changes");

  const result = status && (await runBrandCapability({ capability: status, input: { batchId } }));

  const approveAt =
    result?.status === "ok" && isJsonObject(result.data) ? result.data.approveAt : null;

  return typeof approveAt === "string" ? { approveAt, batchId, published: false } : null;
}

function refuse(message: string) {
  return { content: [{ text: message, type: "text" as const }], isError: true };
}

async function callTool(capability: BrandCapability, input: unknown, ctx: ServerContext) {
  const state = ctx.mcpReq.requestState<string>();

  if (capability.effect === "propose" && state?.startsWith(toRequestState(""))) {
    const stored = await answerOpenedLink(ctx, state.slice(toRequestState("").length));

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
            message: "Read the changes and approve them with your passkey.",
            url: proposed.approveAt,
          }),
        },
        requestState: toRequestState(proposed.batchId),
      })
    : answer(result.data);
}

function registerTools(server: McpServer) {
  for (const capability of BRAND_CAPABILITIES) {
    const { description, destructive, effect, fileInputs, input, name, output, title } = capability;

    server.registerTool(
      name,
      {
        // ChatGPT fills these with a file of the chat: https://developers.openai.com/plugins/reference
        ...(fileInputs.length > 0 && { _meta: { "openai/fileParams": fileInputs } }),
        annotations: {
          destructiveHint: destructive,
          idempotentHint: effect === "read",
          openWorldHint: capability.reachesOut,
          readOnlyHint: effect === "read",
          title,
        },
        description,
        inputSchema: input,
        outputSchema: output,
        title,
      },
      (sent, ctx) => callTool(capability, sent, ctx),
    );
  }
}

const handler = createMcpHandler(registerTools, {
  // Unless told otherwise, the library offers news of changes to the tools and holds a stream open for it.
  capabilities: { tools: { listChanged: false } },
  instructions: MCP_INSTRUCTIONS,
  serverInfo: { name: "zoonk-brands", version: SERVER_VERSION },
});

const authorized = withMcpAuth(
  handler,
  async (_request, token) => {
    const tool = token ? await checkToolToken() : null;
    return tool && token ? { ...tool, token } : undefined;
  },
  {
    required: true,
    resourceMetadataPath: `/.well-known/oauth-protected-resource${new URL(MCP_URL).pathname}`,
    resourceUrl: API_URL,
  },
);

export { authorized as DELETE, authorized as GET, authorized as POST };
