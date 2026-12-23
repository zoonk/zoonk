import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GROK_TERMINAL_CLIENT_ID } from "@zoonk/utils/company-ai-tools";
import { describe, expect, it } from "vitest";
import { MCP_URL } from "./mcp-url";
import { getPluginFiles } from "./plugin-files";

const SKILLS = join(import.meta.dirname, "../../public/.well-known/agent-skills");
const skill = readFileSync(join(SKILLS, "zoonk-brands/SKILL.md"), "utf8");
const files = getPluginFiles(skill);

const manifests = ["plugin.json", ".claude-plugin/plugin.json", ".antigravity-plugin/plugin.json"];
const servers = ["mcp.json", ".mcp.json", "mcp_config.json", ".claude-plugin/plugin.json"];

function readJson(path: string) {
  return JSON.parse(files[path] ?? "null") as unknown;
}

describe("the plugin every tool installs", () => {
  it("has one name, version and description, and the skill's words", () => {
    const [first, ...others] = manifests.map((path) => {
      const { description, name, version } = readJson(path) as Record<string, string>;
      return { description, name, version };
    });

    expect(first).toMatchObject({
      name: "zoonk",
      version: expect.stringMatching(/^\d+\.\d+\.\d+$/u),
    });

    expect(skill).toContain(`description: ${first?.description} Use when `);
    expect(others).toStrictEqual(others.map(() => first));
  });

  it("sends every tool to the address the skill names", () => {
    const addresses = servers.map((path) => {
      const { mcpServers } = readJson(path) as {
        mcpServers: { zoonk: { serverUrl?: string; url?: string } };
      };

      return mcpServers.zoonk.url ?? mcpServers.zoonk.serverUrl;
    });

    expect(skill).toContain(`\`${MCP_URL}\``);
    expect(new Set(addresses)).toStrictEqual(new Set([MCP_URL]));
  });

  it("logs Grok's terminal in with its own client, and no other tool", () => {
    const naming = Object.keys(files).filter((path) => files[path]?.includes("zoonk-grok"));

    expect(GROK_TERMINAL_CLIENT_ID).toBe("zoonk-grok");
    expect(naming).toStrictEqual([".mcp.json"]);
  });
});
