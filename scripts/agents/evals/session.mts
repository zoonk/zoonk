import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { type Sandbox } from "./sandbox.mts";
import { type Call, type EvalCase } from "./types.mts";

const ENVIRONMENT = join(import.meta.dirname, "environment");
const MINUTE_MS = 60_000;

type Session = {
  effort: string;
  evalCase: EvalCase;
  minutes: number;
  model: string;
  sandbox: Sandbox;
};

export type SessionResult = {
  calls: Call[];
  /** Set when the session never got a fair try, such as a usage limit. The run doesn't count. */
  invalid?: string;
  /** Stopped by the time limit, so a check it never reached says little about the agent. */
  outOfTime: boolean;
  reply: string;
  seconds: number;
};

type Block = {
  content?: unknown;
  id?: string;
  input?: Record<string, unknown>;
  is_error?: boolean;
  name?: string;
  text?: string;
  tool_use_id?: string;
  type: string;
};

type Event = {
  is_error?: boolean;
  message?: { content?: Block[] | string };
  result?: string;
  type: string;
};

function claudeArguments({ effort, evalCase, model, sandbox }: Session): string[] {
  const servers = {
    "t3-code": {
      args: [join(ENVIRONMENT, "t3-server.mts")],
      command: process.execPath,
      env: { ZOONK_EVAL_SESSION: sandbox.sessionId },
    },
  };

  const options = {
    "--append-system-prompt-file": join(ENVIRONMENT, "system-prompt.md"),
    "--effort": effort,
    "--mcp-config": JSON.stringify({ mcpServers: servers }),
    "--model": model,
    "--output-format": "stream-json",
    "--permission-mode": "bypassPermissions",
    "--session-id": sandbox.sessionId,
    "--setting-sources": "project",
  };

  return [
    "-p",
    evalCase.prompt.replaceAll("{scratch}", sandbox.checkout.scratch),
    "--no-session-persistence",
    "--strict-mcp-config",
    "--verbose",
    ...Object.entries(options).flat(),
  ];
}

function resultText(content: unknown): string {
  if (Array.isArray(content)) {
    return content.map((part: Block) => part.text ?? "").join("\n");
  }

  return typeof content === "string" ? content : "";
}

/** Collects the calls and the last message from the events a session prints. */
function createRecorder(doneAfter: EvalCase["doneAfter"]) {
  const calls: Call[] = [];
  const open = new Map<string, Call>();
  const state = { done: false, ended: false, failed: false, reply: "" };

  const start = ({ id = "", input = {}, name = "" }: Block) => {
    const text = typeof input.command === "string" ? input.command : JSON.stringify(input);
    const call: Call = { failed: false, input, output: "", text, tool: name };
    calls.push(call);
    open.set(id, call);
  };

  const close = (block: Block) => {
    const call = open.get(block.tool_use_id ?? "");

    if (call) {
      call.failed = block.is_error === true;
      call.output = resultText(block.content);
      state.done ||= doneAfter?.(call) ?? false;
    }
  };

  const record = (event: Event) => {
    if (event.type === "result") {
      state.ended = true;
      state.failed = event.is_error === true;
      state.reply = event.result ?? state.reply;
    }

    for (const block of Array.isArray(event.message?.content) ? event.message.content : []) {
      if (block.type === "tool_use") {
        start(block);
      } else if (block.type === "tool_result") {
        close(block);
      } else if (block.type === "text" && event.type === "assistant") {
        state.reply = block.text ?? "";
      }
    }
  };

  return { calls, record, state };
}

const LIMIT = /hit your (?:session|weekly|usage) limit|usage limit|Not logged in|Invalid API key/iu;

function invalidReason({ calls, state }: ReturnType<typeof createRecorder>): string | undefined {
  // An account can reach its limit partway through a case, which says nothing about the agent.
  if (state.failed && LIMIT.test(state.reply)) {
    return state.reply;
  }

  return calls.length > 0 || state.ended ? undefined : "The session never started";
}

export async function runSession(session: Session): Promise<SessionResult> {
  const { evalCase, minutes, sandbox } = session;
  const started = Date.now();

  const child = spawn(
    "/usr/bin/sandbox-exec",
    ["-p", sandbox.profile, "claude", ...claudeArguments(session)],
    { cwd: sandbox.repo, env: sandbox.env, stdio: ["ignore", "pipe", "pipe"] },
  );

  let outOfTime = false;

  const timer = setTimeout(() => {
    outOfTime = true;
    child.kill();
  }, minutes * MINUTE_MS);

  const log = createWriteStream(join(sandbox.run, "session.jsonl"));
  child.stderr.pipe(createWriteStream(join(sandbox.run, "session.err")));
  const recorder = createRecorder(evalCase.doneAfter);

  for await (const line of createInterface({ input: child.stdout })) {
    log.write(`${line}\n`);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Claude Code's stream-json events; every field read is optional.
    recorder.record(JSON.parse(line) as Event);

    if (recorder.state.done) {
      child.kill();
    }
  }

  clearTimeout(timer);
  log.end();

  return {
    calls: recorder.calls,
    invalid: invalidReason(recorder),
    outOfTime,
    reply: recorder.state.reply,
    seconds: Math.round((Date.now() - started) / 1000),
  };
}
