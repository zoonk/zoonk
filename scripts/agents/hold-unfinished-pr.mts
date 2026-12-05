import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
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

const stopSchema = z.object({ stop_hook_active: z.boolean().optional() });

export type ThreadPr = {
  number: number;
  running: string[];
  unresolvedThreads: number;
  watching: boolean;
};

function openPullRequests(threadId: string): { url: string; watching: boolean }[] {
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
    .filter((pr) => pr.state === "open")
    .map((pr) => ({ url: pr.url, watching: pr.watching }));
}

function isRunningUnwatched(pr: ThreadPr): boolean {
  return !pr.watching && pr.running.length > 0;
}

function isSettledWithOpenThreads(pr: ThreadPr): boolean {
  return pr.running.length === 0 && pr.unresolvedThreads > 0;
}

/**
 * `continued` is a turn a stop hook already kept going. It's held again only for running work,
 * which watching settles, so a session that leaves a thread for the owner isn't held forever.
 */
export function holdReason({
  continued,
  prs,
}: {
  continued: boolean;
  prs: ThreadPr[];
}): string | null {
  const running = prs.filter((pr) => isRunningUnwatched(pr));
  const unresolved = continued ? [] : prs.filter((pr) => isSettledWithOpenThreads(pr));

  if (running.length === 0 && unresolved.length === 0) {
    return null;
  }

  return [
    ...running.map((pr) => `PR #${pr.number} still has work running: ${summarize(pr.running)}.`),
    ...(running.length > 0
      ? [
          `Ending the turn now hands it back unfinished. Call T3 Code's \`watch_pull_request\` for it (until "checks") and end your turn. On each wake, run \`pnpm pr:status <pr>\` and handle what it reports; unwatch and hand back only once it says the PR is done.`,
        ]
      : []),
    ...unresolved.map(
      (pr) =>
        `PR #${pr.number} has ${pr.unresolvedThreads} unresolved review thread(s), and GitHub won't merge it until every one is resolved.`,
    ),
    ...(unresolved.length > 0
      ? [
          "Judge, answer and resolve each thread (zoonk-pull-request, step 3), push the fixes in one batch and watch the PR again; hand back only once `pnpm pr:status <pr>` says it's done. A thread that needs the owner's decision still gets a reply saying so and is resolved, and goes in your handoff.",
        ]
      : []),
  ].join("\n");
}

async function threadPullRequests(threadId: string): Promise<ThreadPr[]> {
  const listed = openPullRequests(threadId);
  const reads = await Promise.allSettled(listed.map((pr) => readPrFacts(pr.url)));

  return reads
    .map((read, index) => ({ read, watching: listed[index]?.watching ?? false }))
    .flatMap(({ read, watching }) =>
      read.status === "fulfilled" ? [{ pr: read.value, watching }] : [],
    )
    .filter(({ pr }) => pr.open && !pr.isDraft)
    .map(({ pr, watching }) => ({
      number: pr.number,
      running: prProgress(pr).running,
      unresolvedThreads: pr.unresolvedThreads,
      watching,
    }));
}

function wasContinued(): boolean {
  try {
    const input = stopSchema.safeParse(JSON.parse(readFileSync(0, "utf8")));
    return input.success && input.data.stop_hook_active === true;
  } catch {
    return false;
  }
}

if (import.meta.main) {
  const threadId = process.env.T3CODE_THREAD_ID;

  if (threadId) {
    try {
      const reason = holdReason({
        continued: wasContinued(),
        prs: await threadPullRequests(threadId),
      });

      if (reason !== null) {
        process.stderr.write(`${reason}\n`);
        process.exitCode = 2;
      }
    } catch {
      // A missing t3 CLI, an offline GitHub or a changed payload never keeps an agent from ending its turn.
    }
  }
}
