import {
  ANTIGRAVITY_INSTALL,
  CLAUDE_CODE_INSTALL,
  CODEX_INSTALL,
  GROK_TERMINAL_CLIENT_ID,
  GROK_TERMINAL_INSTALL,
  PLUGIN_REPOSITORY,
} from "@zoonk/utils/company-ai-tools";
import {
  CATEGORY,
  EXAMPLES,
  LONG_DESCRIPTION,
  PRIVACY_URL,
  PUBLISHER,
  SHORT_DESCRIPTION,
  SITE,
  SUPPORT_URL,
  TERMS_URL,
  TITLE,
} from "./listing.ts";
import { MCP_URL } from "./mcp-url.ts";

/** Tools keep the copy they installed until this changes. */
const VERSION = "1.2.0";

const NAME = "zoonk";
const REPOSITORY = `https://github.com/${PLUGIN_REPOSITORY}`;
const LOGO = "assets/logo.svg";

const AUTHOR = { name: PUBLISHER, url: "https://zoonk.com" };

/** What ChatGPT and Codex show. `composerIcon` is the small one beside a message. */
const OPENAI_LISTING = {
  brandColor: "#000000",
  brandColorDark: "#FFFFFF",
  category: CATEGORY,
  composerIcon: `./${LOGO}`,
  defaultPrompt: EXAMPLES,
  developerName: PUBLISHER,
  displayName: TITLE,
  logo: `./${LOGO}`,
  longDescription: LONG_DESCRIPTION,
  privacyPolicyURL: PRIVACY_URL,
  shortDescription: SHORT_DESCRIPTION,
  supportURL: SUPPORT_URL,
  termsOfServiceURL: TERMS_URL,
  websiteURL: SITE,
};

type Skill = { description: string; name: string; text: string };

function readSkill(text: string): Skill {
  const { description, name } =
    /^---\nname: (?<name>\S+)\ndescription: (?<description>[^\n]+)\n---\n/u.exec(text)?.groups ??
    {};

  if (!name || !description) {
    throw new Error("The skill has to start with its name and description");
  }

  if (description.includes(": ")) {
    throw new Error("A colon in the skill's description ends its YAML, and strict tools refuse it");
  }

  return { description, name, text };
}

/** The skill says what it's for, then when to use it. A person choosing a plugin needs the first. */
function describe(skill: Skill): string {
  return skill.description.split(" Use when ")[0] ?? skill.description;
}

function toReadme(description: string): string {
  return `# ${TITLE}

${description}

You need a [page for your company](${SITE}) with an active plan. Installing this connects your AI to it: you log in to Zoonk once, in your browser, and pick your company. Your AI reads the page, its courses, what customers ask and the numbers. Whatever it suggests waits until someone on your team approves it with a passkey.

## Install

**Claude Code**

\`\`\`sh
${CLAUDE_CODE_INSTALL}
\`\`\`

**Codex**

\`\`\`sh
${CODEX_INSTALL}
\`\`\`

**Grok Build, in the terminal**

\`\`\`sh
${GROK_TERMINAL_INSTALL}
\`\`\`

**Antigravity**

\`\`\`sh
${ANTIGRAVITY_INSTALL}
\`\`\`

[Every other tool](${SITE}/docs), Claude, ChatGPT, Grok and Muse Code included.

## Then ask

${EXAMPLES.map((example) => `> - ${example}`).join("\n")}

[What you can ask](${SITE}/docs/asking) · [How approval works](${SITE}/docs/approving) · [Privacy](${PRIVACY_URL}) · [Terms](${TERMS_URL}) · [Help](${SUPPORT_URL})

These files are written from [zoonk/zoonk](https://github.com/zoonk/zoonk). Send changes there.
`;
}

/**
 * One folder every tool installs from. `plugin.json` and `mcp.json` follow agent-plugins.org, which
 * allows no other field; a tool that needs more, or its own names, has files of its own.
 */
export function getPluginFiles(skillText: string): Record<string, string> {
  const skill = readSkill(skillText);
  const description = describe(skill);

  const json = {
    ".agents/plugins/marketplace.json": {
      interface: { displayName: TITLE },
      name: NAME,
      plugins: [
        {
          category: CATEGORY,
          name: NAME,
          policy: { authentication: "ON_INSTALL", installation: "AVAILABLE" },
          source: { path: "./", source: "local" },
        },
      ],
    },
    ".antigravity-plugin/plugin.json": {
      $schema: "https://antigravity.google/schemas/v1/plugin.json",
      author: AUTHOR,
      description,
      displayName: TITLE,
      logo: LOGO,
      name: NAME,
      suggestedPrompts: EXAMPLES,
      version: VERSION,
    },
    ".claude-plugin/marketplace.json": {
      description,
      name: NAME,
      owner: { name: PUBLISHER },
      plugins: [{ description, name: NAME, source: "./" }],
    },
    ".claude-plugin/plugin.json": {
      author: AUTHOR,
      description,
      displayName: TITLE,
      homepage: SITE,
      license: "MIT",
      // Claude reads `.mcp.json` too, where the login is Grok's.
      mcpServers: { [NAME]: { type: "http", url: MCP_URL } },
      name: NAME,
      privacyPolicyUrl: PRIVACY_URL,
      repository: REPOSITORY,
      version: VERSION,
    },
    ".mcp.json": {
      mcpServers: {
        [NAME]: { oauth: { clientId: GROK_TERMINAL_CLIENT_ID }, type: "http", url: MCP_URL },
      },
    },
    "mcp.json": {
      $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
      mcpServers: { [NAME]: { type: "streamable-http", url: MCP_URL } },
    },
    "mcp_config.json": { mcpServers: { [NAME]: { serverUrl: MCP_URL } } },
    "plugin.json": {
      $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
      author: AUTHOR,
      description,
      extensions: { "com.openai": { interface: OPENAI_LISTING } },
      homepage: SITE,
      license: "MIT",
      name: NAME,
      repository: REPOSITORY,
      version: VERSION,
    },
  };

  return {
    ...Object.fromEntries(
      Object.entries(json).map(([path, value]) => [path, `${JSON.stringify(value, null, 2)}\n`]),
    ),
    "README.md": toReadme(description),
    [`skills/${skill.name}/SKILL.md`]: skill.text,
  };
}
