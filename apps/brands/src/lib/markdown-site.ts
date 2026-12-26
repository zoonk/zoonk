import { type MarkdownSite } from "@zoonk/page-markdown/site";
import { getDocPath } from "@zoonk/ui/lib/site-docs";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { BRANDS_URL } from "@zoonk/utils/url";
import { DOC_SLUGS } from "../docs/slugs";
import { MCP_URL } from "../plugin/mcp-url";

const getPriceFacts = () => ({
  currency: DEFAULT_CURRENCY.toUpperCase(),
  prices: "In US dollars, the same in every country.",
});

/**
 * The public pages an AI agent reads as Markdown (`@zoonk/page-markdown`), and `llms.txt`'s list.
 * @lintignore `next.config.ts` and the build script read it.
 */
export const MARKDOWN_SITE: MarkdownSite = {
  groups: [
    {
      pages: [
        { facts: getPriceFacts, path: "/" },
        { facts: getPriceFacts, path: "/pricing" },
        { path: "/terms" },
      ],
      title: "Pages",
    },
    {
      links: [{ title: "OpenAPI document", url: `${BRANDS_URL}/docs/openapi.json` }],
      pages: DOC_SLUGS.map((slug) => ({
        file: `/docs/${slug}.md`,
        oneLanguage: true,
        path: getDocPath(slug),
      })),
      title: "Docs",
    },
    {
      links: [
        {
          note: "the order to work in",
          title: "zoonk-brands",
          url: `${BRANDS_URL}/.well-known/agent-skills/zoonk-brands/SKILL.md`,
        },
        {
          note: `the skill and our MCP address (${MCP_URL}), for Claude Code, Codex, Grok Build and Antigravity`,
          title: "Plugin",
          url: "https://github.com/zoonk/plugin",
        },
      ],
      pages: [],
      title: "Skill",
    },
  ],
  locales: SUPPORTED_LOCALES,
  name: "Zoonk for Brands",
  starts: [],
  url: BRANDS_URL,
  without: [],
};
