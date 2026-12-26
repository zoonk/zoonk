import { readFileSync } from "node:fs";
import { join } from "node:path";
import { proposalInput } from "@zoonk/core/teams/proposals/proposal-contract";
import { getDocMap, getDocPath } from "@zoonk/ui/lib/site-docs";
import { getClaudeInstallUrl } from "@zoonk/utils/company-ai-tools";
import { describe, expect, it, vi } from "vitest";
import { SITE_PATHS } from "../lib/site-paths";
import { DOC_SLUGS } from "./slugs";

vi.mock("server-only", () => ({}));

const MCP_URL = "https://api.zoonk.com/mcp";
const DOCS = join(import.meta.dirname, "../../public/docs");
const ID = "019b4d5e-7a10-7c3e-9f00-0000000000a1";

function readGuide(slug: string): string {
  return readFileSync(join(DOCS, `${slug}.md`), "utf8");
}

describe("the guides for a company's own AI", () => {
  it("links only to pages there are, and lists every guide", () => {
    const known = new Set<string>([
      ...DOC_SLUGS.map((slug) => getDocPath(slug)),
      ...SITE_PATHS,
      "/docs/openapi.json",
    ]);

    const links = DOC_SLUGS.flatMap((slug) =>
      [...readGuide(slug).matchAll(/\]\((?<href>\/[^)]*)\)/gu)].map(
        (match) => match.groups?.href ?? "",
      ),
    );

    const listed = getDocMap(DOC_SLUGS, readGuide("index")).flatMap(({ pages }) => pages);

    expect(links.filter((href) => !known.has(href))).toStrictEqual([]);
    expect(new Set(["index", ...listed.map(({ slug }) => slug)])).toStrictEqual(new Set(DOC_SLUGS));
  });

  it("opens Claude's own page with our address in it", () => {
    expect(readGuide("claude")).toContain(`(${getClaudeInstallUrl(MCP_URL)})`);
  });

  it("shows a request our API takes", () => {
    const [, example = ""] = /```json\n(?<json>[\s\S]*?)```/u.exec(readGuide("command-line")) ?? [];
    const request: unknown = JSON.parse(example.replaceAll(/"(?:TEAM|TRAINING)_ID"/gu, `"${ID}"`));

    expect(proposalInput.safeParse(request).error).toBeUndefined();
  });

  it("never names the other product's commands", () => {
    expect(
      DOC_SLUGS.filter((slug) => /zoonk brand\b|--brand\b/u.test(readGuide(slug))),
    ).toStrictEqual([]);
  });
});
