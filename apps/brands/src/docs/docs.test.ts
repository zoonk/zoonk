import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ANTIGRAVITY_INSTALL,
  CLAUDE_CODE_INSTALL,
  CODEX_INSTALL,
  GROK_TERMINAL_INSTALL,
  getClaudeInstallUrl,
  getGrokBuildInstallUrl,
  getMuseCodeInstall,
} from "@zoonk/utils/company-ai-tools";
import { describe, expect, it } from "vitest";
import { MCP_URL } from "../plugin/mcp-url";
import { getDocMap } from "./doc-map";
import { DOC_SLUGS, getDocPath } from "./slugs";

const PUBLIC = join(import.meta.dirname, "../../public");

function readPublic(path: string): string {
  return readFileSync(join(PUBLIC, path), "utf8");
}

describe("the guide to connecting an AI tool", () => {
  it.each([
    ["claude", `(${getClaudeInstallUrl(MCP_URL)})`],
    ["claude", CLAUDE_CODE_INSTALL],
    ["chatgpt", CODEX_INSTALL],
    ["grok", `(${getGrokBuildInstallUrl(MCP_URL)})`],
    ["grok", GROK_TERMINAL_INSTALL],
    ["muse", getMuseCodeInstall(MCP_URL)],
    ["antigravity", ANTIGRAVITY_INSTALL],
  ])("connects %s the way the dashboard does", (slug, way) => {
    expect(readPublic(`docs/${slug}.md`)).toContain(way);
  });

  it("links only to pages it has, and lists each for an AI", () => {
    const known = new Set<string>([
      ...DOC_SLUGS.map((slug) => getDocPath(slug)),
      "/",
      "/docs/openapi.json",
    ]);

    const links = DOC_SLUGS.flatMap((slug) =>
      [...readPublic(`docs/${slug}.md`).matchAll(/\]\((?<href>\/[^)]*)\)/gu)].map(
        (match) => match.groups?.href ?? "",
      ),
    );

    const index = readPublic("llms.txt");

    expect(links.filter((href) => !known.has(href))).toStrictEqual([]);
    expect(DOC_SLUGS.filter((slug) => !index.includes(`/docs/${slug}.md)`))).toStrictEqual([]);
  });

  it("leads to every page from the list beside the text", () => {
    const listed = getDocMap(readPublic("docs/index.md")).flatMap(({ pages }) => pages);
    const reached = new Set<string>(["index", ...listed.map(({ slug }) => slug)]);

    expect(DOC_SLUGS.filter((slug) => !reached.has(slug))).toStrictEqual([]);
  });

  it("publishes the skill a tool can check", () => {
    const { skills } = JSON.parse(readPublic(".well-known/agent-skills/index.json")) as {
      skills: { digest: string; url: string }[];
    };

    const stale = skills.filter(({ digest, url }) => {
      const hash = createHash("sha256").update(readPublic(url)).digest("hex");
      return digest !== `sha256:${hash}`;
    });

    expect(stale).toStrictEqual([]);
  });
});
