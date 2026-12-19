import { execFile } from "node:child_process";
import { appendFile, readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { logWarning } from "@zoonk/utils/logger";
import { z } from "zod";
import { plural } from "./comparisons/words";
import { formatDollars } from "./format";

const run = promisify(execFile);

const entrySchema = z.object({
  at: z.string(),
  branch: z.string(),
  command: z.string(),
  taskId: z.string(),
  usd: z.number(),
});

type Entry = z.infer<typeof entrySchema>;

async function git(args: string[]): Promise<string> {
  const { stdout } = await run("git", args);
  return stdout.trim();
}

/**
 * Kept beside the repository's shared git data, so every worktree of a branch adds to one total and
 * nothing is committed.
 */
async function ledgerFile(): Promise<string> {
  const common = await git(["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  return path.join(common, "zoonk-eval-spend.jsonl");
}

function currentBranch(): Promise<string> {
  return git(["rev-parse", "--abbrev-ref", "HEAD"]);
}

async function readEntries(): Promise<Entry[]> {
  const text = await ledgerFile()
    .then((file) => readFile(file, "utf8"))
    .catch(() => "");

  return text
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        const parsed = entrySchema.safeParse(JSON.parse(line));
        return parsed.success ? [parsed.data] : [];
      } catch {
        return [];
      }
    });
}

/** A failed write only loses the line, never the run that paid for it. */
export async function recordSpend({
  command,
  taskId,
  usd,
}: Pick<Entry, "command" | "taskId" | "usd">): Promise<void> {
  if (usd <= 0) {
    return;
  }

  try {
    const entry = {
      at: new Date().toISOString(),
      branch: await currentBranch(),
      command,
      taskId,
      usd,
    };

    await appendFile(await ledgerFile(), `${JSON.stringify(entry)}\n`);
  } catch (error) {
    logWarning("Couldn't add this run's spend to the branch's eval ledger", { error });
  }
}

/**
 * Each command's forecast prices only that command, so a branch's spend adds up unseen across many
 * small ones; this says what the branch already paid for the task's evals.
 */
export async function describeBranchSpend(taskId: string): Promise<string> {
  const branch = await currentBranch().catch(() => null);

  if (!branch) {
    return `${taskId}: spend so far is unknown outside a git checkout.`;
  }

  const recorded = await readEntries();
  const entries = recorded.filter((entry) => entry.branch === branch && entry.taskId === taskId);

  if (entries.length === 0) {
    return `${taskId}: nothing recorded on ${branch} yet.`;
  }

  const usd = entries.reduce((total, entry) => total + entry.usd, 0);
  const since = entries[0]?.at.slice(0, 10);

  return `${taskId}: ${formatDollars(usd)} already spent on ${branch} over ${plural(entries.length, "command")} since ${since}.`;
}
