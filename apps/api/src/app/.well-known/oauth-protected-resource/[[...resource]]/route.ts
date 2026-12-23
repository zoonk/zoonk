import { AUTH_BASE_PATH } from "@/lib/auth-base-path";
import { BRAND_PROPOSE_SCOPE, BRAND_READ_SCOPE, MCP_URL } from "@zoonk/auth/brand-access-contract";
import { API_URL } from "@zoonk/utils/url";
import { generateProtectedResourceMetadata, metadataCorsOptionsRequestHandler } from "mcp-handler";

/** Where a tool learns who signs people in for our MCP server, whichever of its two addresses it asks. */
export function GET() {
  const metadata = generateProtectedResourceMetadata({
    additionalMetadata: {
      bearer_methods_supported: ["header"],
      resource_name: "Zoonk for Brands",
      scopes_supported: [BRAND_READ_SCOPE, BRAND_PROPOSE_SCOPE, "offline_access"],
    },
    authServerUrls: [new URL(AUTH_BASE_PATH, API_URL).toString()],
    resourceUrl: MCP_URL,
  });

  return Response.json(metadata, { headers: { "access-control-allow-origin": "*" } });
}

export const OPTIONS = metadataCorsOptionsRequestHandler();
