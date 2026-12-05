import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Verdict, settleHandBack } from "../pr/hand-back.mts";
import { notReadyMessage } from "../pr/ready.mts";

/** Both Claude Code and Codex stop the hook after 600 seconds; the reviewers usually finish in 2 to 6 minutes. */
const DEADLINE_MS = 480_000;

type StopInput = { cwd: string; session: string; stopHookActive: boolean };

function field(input: unknown, key: string): unknown {
  return typeof input === "object" && input !== null
    ? (Reflect.get(input, key) as unknown)
    : undefined;
}

function readStopInput(): StopInput {
  const input: unknown = JSON.parse(readFileSync(0, "utf8"));
  const cwd = field(input, "cwd");
  const session = field(input, "session_id");

  return {
    cwd: typeof cwd === "string" ? cwd : process.cwd(),
    session: typeof session === "string" ? session : "unknown",
    stopHookActive: field(input, "stop_hook_active") === true,
  };
}

function currentBranch(cwd: string): string {
  return execFileSync("git", ["-C", cwd, "branch", "--show-current"], { encoding: "utf8" }).trim();
}

function lastBlockFile(session: string): string {
  const folder = join(tmpdir(), "zoonk-stop-hand-back");
  mkdirSync(folder, { recursive: true });
  return join(folder, `${session.replaceAll(/[^\w-]/gu, "")}.json`);
}

function readLastBlock(file: string): string {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

/**
 * Lets the turn end the second time it meets the same state, so a session that can't settle it
 * (the owner is answering a thread) isn't held forever. A new thread or a new commit blocks again.
 */
export function shouldBlock({
  lastBlock,
  signature,
  stopHookActive,
}: {
  lastBlock: string;
  signature: string;
  stopHookActive: boolean;
}): boolean {
  return !(stopHookActive && lastBlock === signature);
}

function signatureOf(head: string, verdict: Verdict): string {
  return JSON.stringify({ head, ...verdict });
}

async function main(): Promise<void> {
  const input = readStopInput();
  const branch = currentBranch(input.cwd);

  if (!branch || branch === "main") {
    return;
  }

  const result = await settleHandBack({
    deadline: Date.now() + DEADLINE_MS,
    includeChecks: false,
    ref: { branch },
  });

  if (!result || result.pr.draft) {
    return;
  }

  const { pr, verdict } = result;

  if (verdict.problems.length === 0 && verdict.waiting.length === 0) {
    return;
  }

  const file = lastBlockFile(input.session);
  const signature = signatureOf(pr.head, verdict);

  if (
    !shouldBlock({
      lastBlock: readLastBlock(file),
      signature,
      stopHookActive: input.stopHookActive,
    })
  ) {
    return;
  }

  writeFileSync(file, signature);

  process.stdout.write(
    JSON.stringify({ decision: "block", reason: notReadyMessage({ pr, verdict }) }),
  );
}

if (import.meta.main) {
  await main().catch((error: unknown) => {
    process.stderr.write(`The hand-back check couldn't read the pull request: ${String(error)}\n`);
  });
}
