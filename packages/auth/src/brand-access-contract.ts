import { API_URL } from "@zoonk/utils/url";

export const BRAND_READ_SCOPE = "brand:read";

/** Proposing only: no scope lets a tool approve. */
export const BRAND_PROPOSE_SCOPE = "brand:propose";

export type BrandScope = typeof BRAND_PROPOSE_SCOPE | typeof BRAND_READ_SCOPE;

export function isBrandScope(scope: string): scope is BrandScope {
  return scope === BRAND_READ_SCOPE || scope === BRAND_PROPOSE_SCOPE;
}

/** The customer CLI's public client. Staff's is another one, so neither login ever holds both. */
export const BRANDS_CLI_CLIENT_ID = "zoonk-brands-cli";

/** Cursor identifies itself with a fixed client instead of a metadata document. */
export const CURSOR_CLIENT_ID = "zoonk-cursor";

/** Where every AI tool reaches a company's page. Directories treat another address as another server. */
export const MCP_URL = new URL("/mcp", API_URL).toString();

/** The page on the API where a person picks the company a tool works for. */
export const CONNECT_PATH = "/auth/connect";
