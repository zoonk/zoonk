import { execFile, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import { z } from "zod";
import { readPrFacts } from "../pr/pr-facts.mts";
import { prProgress, summarize } from "../pr/status.mts";

const threadSchema = z.object({
  thread: z.object({
    parentThreadId: z.string().nullable(),
    pendingBackgroundTasks: z
      .array(z.object({ childThreadId: z.string().optional(), kind: z.string() }))
      .default([]),
    pullRequests: z
      .array(
        z.object({
          number: z.number(),
          source: z.string().optional(),
          state: z.string(),
          url: z.string(),
          watching: z.boolean(),
        }),
      )
      .default([]),
  }),
});

const childSchema = z.object({
  thread: z.object({
    parentThreadId: z.string().nullable(),
    settled: z.boolean(),
    status: z.string(),
    title: z.string(),
  }),
});

const stopSchema = z.object({
  last_assistant_message: z.string().nullish(),
  stop_hook_active: z.boolean().optional(),
  transcript_path: z.string().optional(),
});

const run = promisify(execFile);

export type ThreadPr = {
  number: number;
  running: string[];
  unresolvedThreads: number;
  url: string;
  watching: boolean;
};

const T3 = process.env.T3CODE_CLI_PATH ?? "t3";

function showArgs(threadId: string): string[] {
  return ["thread", "show", threadId, "--json", "--messages", "0"];
}

type ThreadFacts = {
  child: boolean;
  children: string[];
  prs: { url: string; watching: boolean }[];
};

function readThread(threadId: string): ThreadFacts {
  const { thread } = threadSchema.parse(
    JSON.parse(
      execFileSync(T3, showArgs(threadId), {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 15_000,
      }),
    ),
  );

  // T3 Code tells delegated children never to watch a PR; their lead does.
  if (thread.parentThreadId !== null) {
    return { child: true, children: [], prs: [] };
  }

  return {
    child: false,
    children: thread.pendingBackgroundTasks.flatMap((task) =>
      task.kind === "subagent" && task.childThreadId ? [task.childThreadId] : [],
    ),
    // T3 Code also links every other layer of a stack this thread's PR sits in (`source: "stack"`).
    // Those are other tasks' PRs to finish, so only the thread's own count.
    prs: thread.pullRequests
      .filter((pr) => pr.state === "open" && pr.source !== "stack")
      .map((pr) => ({ url: pr.url, watching: pr.watching })),
  };
}

function isRunningUnwatched(pr: ThreadPr): boolean {
  return !pr.watching && pr.running.length > 0;
}

function isSettledWithOpenThreads(pr: ThreadPr): boolean {
  return pr.running.length === 0 && pr.unresolvedThreads > 0;
}

/**
 * A child that hasn't reported yet: running, waiting on its own children, or failed on a usage
 * limit and queued to resume (unsettled). One that finished or was cancelled is settled.
 */
export function isPendingChild({ settled, status }: { settled: boolean; status: string }): boolean {
  return !settled && status !== "completed";
}

/**
 * The threads this thread delegated: those T3 Code lists as pending, which it does only between
 * turns, and those this session's transcript names, which covers the turn that's ending.
 */
async function pendingChildren({
  listed,
  threadId,
  transcript,
}: {
  listed: string[];
  threadId: string;
  transcript: string;
}): Promise<string[]> {
  const ids = new Set([
    ...listed,
    ...(transcript.match(/thread:delegated-task:[\w%:.-]+/gu) ?? []),
  ]);

  const reads = await Promise.allSettled(
    [...ids].map(async (id) => {
      const { stdout } = await run(T3, showArgs(id), { timeout: 15_000 });
      return childSchema.parse(JSON.parse(stdout)).thread;
    }),
  );

  return reads.flatMap((read) =>
    read.status === "fulfilled" &&
    read.value.parentThreadId === threadId &&
    isPendingChild(read.value)
      ? [`${read.value.title.replaceAll(/\s+/gu, " ")} (${read.value.status})`]
      : [],
  );
}

/**
 * `continued` is a turn a stop hook already kept going. It's held again only for running work,
 * which watching settles, so a session that leaves a thread for the owner isn't held forever.
 */
export function holdReason({
  children = [],
  continued,
  prs,
}: {
  children?: string[];
  continued: boolean;
  prs: ThreadPr[];
}): string | null {
  const running = prs.filter((pr) => isRunningUnwatched(pr));
  const unresolved = continued ? [] : prs.filter((pr) => isSettledWithOpenThreads(pr));
  const delegated = prs.length > 0 ? children : [];

  if (running.length === 0 && unresolved.length === 0 && delegated.length === 0) {
    return null;
  }

  return [
    ...(delegated.length > 0
      ? [
          `PR ${prs.map((pr) => `#${pr.number}`).join(", ")} is ready while tasks this thread delegated haven't reported: ${delegated.join("; ")}.`,
          "The user would start reviewing before their findings land. Mark the PR a draft and end your turn until each reports, replace a review that can't run with the cross-model review guide's same-family fallback, or cancel a task you no longer need with `task_cancel`. Watching the PR doesn't settle this.",
        ]
      : []),
    ...running.map((pr) => `PR #${pr.number} still has work running: ${summarize(pr.running)}.`),
    ...(running.length > 0
      ? [
          `Ending the turn now leaves it unwatched. Call T3 Code's \`watch_pull_request\` with ${running.map((pr) => `\`{ "url": "${pr.url}", "until": "checks" }\``).join(" and ")} and end your turn. On each wake, run \`pnpm pr:status <pr>\` and handle what it reports; unwatch it only once it says the PR is settled.`,
        ]
      : []),
    ...unresolved.map(
      (pr) => `PR #${pr.number} has ${pr.unresolvedThreads} unresolved review thread(s).`,
    ),
    ...(unresolved.length > 0
      ? [
          "Judge, answer and resolve each thread (zoonk-pull-request, step 3), push the fixes in one batch and watch the PR again until `pnpm pr:status <pr>` says it's settled. A thread that needs the owner's decision still gets a reply saying so and is resolved, and goes in your handoff.",
        ]
      : []),
  ].join("\n");
}

const NAMED_FIND =
  /\b(?:needs?|deserves?|warrants?|gets?|calls? for) (?:its own |a (?:new |separate )?)thread\b|(?<!\bno )\b(?:un-?filed|not filed)\b/iu;

/** A paragraph or a list item, so a link that covers one find doesn't cover the next. */
function findBlocks(message: string): string[] {
  return message.split(/\n\s*\n|\n(?=\s*(?:[-*+]|\d+\.)\s)/u);
}

export function unstartedFindReason(message: string): string | null {
  const unstarted = findBlocks(message).some(
    (block) => NAMED_FIND.test(block) && !block.includes("t3-thread://"),
  );

  if (!unstarted) {
    return null;
  }

  return [
    "Your message leaves a find outside the task for a thread but links none.",
    "AGENTS.md's out-of-task rule is the owner's standing request for that thread, so it counts as the user asking for a new one. Search for a thread or PR that covers it (`t3_thread_search`, `gh pr list`), otherwise start it now with `t3_thread_launch` in a worktree from origin/main, and name its link in your handoff. If the message names no such find, end your turn.",
  ].join("\n");
}

async function threadPullRequests(listed: ThreadFacts["prs"]): Promise<ThreadPr[]> {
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
      url: pr.url,
      watching,
    }));
}

// A payload we can't read is treated as an already-continued turn, so it's never held twice.
const UNREAD_STOP = { stop_hook_active: true };

function readStop(): z.infer<typeof stopSchema> {
  try {
    const input = stopSchema.safeParse(JSON.parse(readFileSync(0, "utf8")));
    return input.success ? input.data : UNREAD_STOP;
  } catch {
    return UNREAD_STOP;
  }
}

function readTranscript(path: string | undefined): string {
  try {
    return path ? readFileSync(path, "utf8") : "";
  } catch {
    return "";
  }
}

if (import.meta.main) {
  const threadId = process.env.T3CODE_THREAD_ID;

  if (threadId) {
    try {
      const stop = readStop();
      const thread = readThread(threadId);
      const prs = await threadPullRequests(thread.prs);

      const children =
        prs.length > 0
          ? await pendingChildren({
              listed: thread.children,
              threadId,
              transcript: readTranscript(stop.transcript_path),
            })
          : [];

      const continued = stop.stop_hook_active === true;

      const reasons = [
        holdReason({ children, continued, prs }),
        continued || thread.child ? null : unstartedFindReason(stop.last_assistant_message ?? ""),
      ].filter((reason) => reason !== null);

      if (reasons.length > 0) {
        process.stderr.write(`${reasons.join("\n")}\n`);
        process.exitCode = 2;
      }
    } catch {
      // A missing t3 CLI, an offline GitHub or a changed payload never keeps an agent from ending its turn.
    }
  }
}
