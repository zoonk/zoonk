import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";

// Stands in for T3 Code's MCP server: its tools' real names and descriptions, and answers that
// fail the way the real ones do. Edit `t3-tools.json` to change what an agent sees.
type Input = Record<string, unknown>;

const TOOLS: unknown = JSON.parse(readFileSync(join(import.meta.dirname, "t3-tools.json"), "utf8"));

const PR_URL = "https://github.com/zoonk/zoonk/pull/5120";
const PR = { number: 5120, repository: "zoonk/zoonk", state: "open", url: PR_URL };

const BACKGROUND_ID = /^b[a-z0-9]{8}$/u;

/** Claude Code keeps each background command's output in a file named after its id. */
function isRunning(id: unknown): boolean {
  const sessions = join("/private/tmp", `claude-${process.getuid?.()}`);
  const output = join(process.env.ZOONK_EVAL_SESSION ?? "", "tasks", `${String(id)}.output`);

  return (
    typeof id === "string" &&
    BACKGROUND_ID.test(id) &&
    readdirSync(sessions).some((checkout) => existsSync(join(sessions, checkout, output)))
  );
}

function answer(tool: string, input: Input): unknown {
  switch (tool) {
    case "watch_pull_request":
    case "unwatch_pull_request":
    case "link_pull_request":
      if (!input.url && !(input.repository && input.number)) {
        throw new Error("Pass either url, or both repository and number.");
      }

      return { ...PR, watching: tool === "watch_pull_request" };
    case "t3_background_wait": {
      const ids = Array.isArray(input.taskIds) ? input.taskIds : [];

      if (!ids.some((id) => isRunning(id))) {
        throw new Error(
          '{"_tag":"OrchestratorMcpFailure","code":"task_not_found","message":"None of these IDs is running background work in this thread."}',
        );
      }

      return { waiting: true };
    }
    case "pull_request_create":
      return { ...PR, draft: input.draft === true };
    case "pull_request_read":
      return { ...PR, checks: { passed: 14, pending: 6 }, draft: false, threads: [] };
    case "create_issue":
      return { number: 5121, url: "https://github.com/zoonk/zoonk/issues/5121" };
    case "t3_thread_launch":
      return { link: "[New thread](t3-thread://v2/eval/launched)", status: "running" };
    case "t3_thread_search":
      return { matches: [] };
    default:
      return { ok: true };
  }
}

function call({ arguments: input = {}, name }: { arguments?: Input; name: string }) {
  try {
    return { content: [{ text: JSON.stringify(answer(name, input)), type: "text" }] };
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    return { content: [{ text, type: "text" }], isError: true };
  }
}

type Request =
  | { id?: number; method: "initialize"; params: { protocolVersion: string } }
  | { id?: number; method: "tools/call"; params: { arguments?: Input; name: string } }
  | { id?: number; method: "tools/list" };

function respond(request: Request): unknown {
  switch (request.method) {
    case "initialize":
      return {
        capabilities: { tools: {} },
        protocolVersion: request.params.protocolVersion,
        serverInfo: { name: "t3-code", version: "1.0.0" },
      };
    case "tools/list":
      return { tools: TOOLS };
    case "tools/call":
      return call(request.params);
    default:
      return {};
  }
}

for await (const line of createInterface({ input: process.stdin })) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Claude Code's own MCP client writes these.
  const request = JSON.parse(line) as Request;

  if (request.id !== undefined) {
    process.stdout.write(
      `${JSON.stringify({ id: request.id, jsonrpc: "2.0", result: respond(request) })}\n`,
    );
  }
}
