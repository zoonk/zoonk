/** Cursor identifies itself with a fixed client instead of a document it publishes. */
export const CURSOR_CLIENT_ID = "zoonk-cursor";

export const COMMAND_LINE_LOGIN = "npx zoonk login";

const TOOL_NAME = "Zoonk";

/** Claude's own page, with our server's name and address filled in. */
export function getClaudeInstallUrl(mcpUrl: string): string {
  const url = new URL("https://claude.ai/customize/connectors");
  url.searchParams.set("modal", "add-custom-connector");
  url.searchParams.set("connectorName", TOOL_NAME);
  url.searchParams.set("connectorUrl", mcpUrl);
  return url.toString();
}

/** Cursor's own page, which opens the app when it's there and says how to get it when it isn't. */
export function getCursorInstallUrl(mcpUrl: string): string {
  const url = new URL("https://cursor.com/install-mcp");
  const config = JSON.stringify({ auth: { CLIENT_ID: CURSOR_CLIENT_ID }, url: mcpUrl });
  url.searchParams.set("name", TOOL_NAME);
  url.searchParams.set("config", btoa(config));
  return url.toString();
}

export const CHATGPT_PLUGINS_URL = "https://chatgpt.com/plugins";

export const GROK_CONNECTORS_URL = "https://grok.com/connectors";
