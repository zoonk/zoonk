/**
 * Tools that publish no document about themselves sign in with a client of ours each. The desktop
 * app keeps the one it had as Cursor.
 */
const GROK_BUILD_CLIENT_ID = "zoonk-cursor";
export const GROK_TERMINAL_CLIENT_ID = "zoonk-grok";
const MUSE_CODE_CLIENT_ID = "zoonk-muse";

const TOOL_NAME = "Zoonk";

/** The public repository `pnpm --filter brands plugin` writes the files of. */
export const PLUGIN_REPOSITORY = "zoonk/plugin";

export const CLAUDE_CODE_INSTALL = `claude plugin install zoonk --marketplace ${PLUGIN_REPOSITORY}`;

export const CODEX_INSTALL = `codex plugin marketplace add ${PLUGIN_REPOSITORY} &&\ncodex plugin add zoonk@zoonk`;

export const GROK_TERMINAL_INSTALL = `grok plugin install ${PLUGIN_REPOSITORY} --trust`;

export const ANTIGRAVITY_INSTALL = `agy plugin install https://github.com/${PLUGIN_REPOSITORY}`;

export const COMMAND_LINE_LOGIN = "npx zoonk login";

/** No plugin file of Muse Code's can hold the client, so the login names it. */
export function getMuseCodeInstall(mcpUrl: string): string {
  return `muse mcp add zoonk --url ${mcpUrl} --user &&\nmuse mcp login zoonk --oauth-client-id ${MUSE_CODE_CLIENT_ID}`;
}

/** Claude's own page, with our server's name and address filled in. */
export function getClaudeInstallUrl(mcpUrl: string): string {
  const url = new URL("https://claude.ai/customize/connectors");
  url.searchParams.set("modal", "add-custom-connector");
  url.searchParams.set("connectorName", TOOL_NAME);
  url.searchParams.set("connectorUrl", mcpUrl);
  return url.toString();
}

/** Opens Grok Build's desktop app, whose links still go through its old name's site. */
export function getGrokBuildInstallUrl(mcpUrl: string): string {
  const url = new URL("https://cursor.com/install-mcp");
  const config = JSON.stringify({ auth: { CLIENT_ID: GROK_BUILD_CLIENT_ID }, url: mcpUrl });
  url.searchParams.set("name", TOOL_NAME);
  url.searchParams.set("config", btoa(config));
  return url.toString();
}

export const CHATGPT_PLUGINS_URL = "https://chatgpt.com/plugins";

export const GROK_CONNECTORS_URL = "https://grok.com/connectors";
