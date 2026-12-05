import { execFileSync } from "node:child_process";
import { z } from "zod";
import { readPrFacts } from "../pr/pr-facts.mts";
import { prProgress, summarize } from "../pr/status.mts";

const threadSchema = z.object({
  thread: z.object({
    parentThreadId: z.string().nullable(),
    pullRequests: z.array(
      z.object({ number: z.number(), state: z.string(), url: z.string(), watching: z.boolean() }),
    ),
  }),
});

function unwatchedPullRequests(threadId: string): string[] {
  const { thread } = threadSchema.parse(
    JSON.parse(
      execFileSync(
        process.env.T3CODE_CLI_PATH ?? "t3",
        ["thread", "show", threadId, "--json", "--messages", "0"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 15_000 },
      ),
    ),
  );

  // T3 Code tells delegated children never to watch a PR; their lead does.
  if (thread.parentThreadId !== null) {
    return [];
  }

  return thread.pullRequests
    .filter((pr) => pr.state === "open" && !pr.watching)
    .map((pr) => pr.url);
}

export function holdReason(prs: { number: number; running: string[] }[]): string | null {
  const held = prs.filter((pr) => pr.running.length > 0);

  if (held.length === 0) {
    return null;
  }

  const lines = held.map(
    (pr) => `PR #${pr.number} still has work running: ${summarize(pr.running)}.`,
  );

  return [
    ...lines,
    `Ending the turn now hands it back unfinished. Call T3 Code's \`watch_pull_request\` for it (until "checks") and end your turn. On each wake, run \`pnpm pr:status <pr>\` and handle what it reports; unwatch and hand back only once it says the PR is done.`,
  ].join("\n");
}

async function heldPullRequests(
  threadId: string,
): Promise<{ number: number; running: string[] }[]> {
  const facts = await Promise.all(unwatchedPullRequests(threadId).map((url) => readPrFacts(url)));

  return facts
    .filter((pr) => !pr.isDraft)
    .map((pr) => ({ number: pr.number, running: prProgress(pr).running }));
}

if (import.meta.main) {
  const threadId = process.env.T3CODE_THREAD_ID;

  if (threadId) {
    try {
      const reason = holdReason(await heldPullRequests(threadId));

      if (reason !== null) {
        process.stderr.write(`${reason}\n`);
        process.exitCode = 2;
      }
    } catch {
      // A missing t3 CLI, an offline GitHub or a changed payload never keeps an agent from ending its turn.
    }
  }
}
