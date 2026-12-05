import { setTimeout as sleep } from "node:timers/promises";
import {
  type CodexReview,
  type PullRequest,
  type PullRequestRef,
  type Thread,
  readPullRequest,
} from "./hand-back-github.mts";

const CUBIC_APP = "cubic-dev-ai";
const POLL_MS = 15_000;

/**
 * cubic and Codex start a few seconds after a push or after the PR is marked ready, so right then
 * every check reads green. One that hasn't shown up after this skipped the commit, as it does for a
 * merge from main.
 */
export const START_WINDOW_MS = 120_000;

export type Verdict = { problems: string[]; waiting: string[] };

type ReviewerState = "done" | "unseen" | "working";

function isText(value: string | false): value is string {
  return typeof value === "string";
}

function cubicState(pr: PullRequest): ReviewerState {
  const runs = pr.checks.filter((check) => check.app === CUBIC_APP);

  if (runs.some((check) => !check.done)) {
    return "working";
  }

  return runs.length > 0 ? "done" : "unseen";
}

function isRunning(review: CodexReview): boolean {
  return review.status !== "completed" && review.status !== "failed";
}

function codexState(pr: PullRequest): ReviewerState {
  const reviews = pr.codexReviews.filter((review) => review.commit === pr.head);

  if (pr.codexReviewing || reviews.some((review) => isRunning(review))) {
    return "working";
  }

  return reviews.length > 0 ? "done" : "unseen";
}

function isWaiting(state: ReviewerState, starting: boolean): boolean {
  return state === "working" || (state === "unseen" && starting);
}

function reviewersWaiting(pr: PullRequest, starting: boolean): string[] {
  return [
    isWaiting(cubicState(pr), starting) && "cubic's review",
    isWaiting(codexState(pr), starting) && "Codex's review",
  ].filter((entry) => isText(entry));
}

function checksWaiting(pr: PullRequest, starting: boolean): string[] {
  const ci = pr.checks.filter((check) => check.app !== CUBIC_APP);

  if (ci.length === 0) {
    return starting ? ["CI to start"] : [];
  }

  const running = ci.filter((check) => !check.done).map((check) => check.name);
  return running.length > 0 ? [`CI (${running.join(", ")})`] : [];
}

function threadLine(thread: Thread): string {
  return `unresolved review thread from ${thread.author}: ${thread.url} ("${thread.excerpt}")`;
}

/**
 * What still runs on the head commit and what stops the PR from being handed back. Drafts have no
 * reviewers to wait for: they review only once it's marked ready.
 */
export function judgeHandBack({
  includeChecks,
  now,
  pr,
}: {
  includeChecks: boolean;
  now: number;
  pr: PullRequest;
}): Verdict {
  const starting = now - pr.reviewSince < START_WINDOW_MS;

  const waiting = [
    ...(pr.draft ? [] : reviewersWaiting(pr, starting)),
    ...(includeChecks ? checksWaiting(pr, starting) : []),
  ];

  const problems = [
    !pr.open && `#${pr.number} isn't open`,
    pr.draft && "it's still a draft: mark it ready",
    pr.conflicting && "it conflicts with main, so CI can't run on it: merge origin/main in",
    ...pr.checks.filter((check) => check.failed).map((check) => `check failed: ${check.name}`),
    ...pr.threads.map((thread) => threadLine(thread)),
  ].filter((entry) => isText(entry));

  return { problems, waiting };
}

/** Reads the PR until nothing is left to wait for or the deadline passes, then judges it. */
export async function settleHandBack({
  deadline,
  includeChecks,
  ref,
}: {
  deadline: number;
  includeChecks: boolean;
  ref: PullRequestRef;
}): Promise<{ pr: PullRequest; verdict: Verdict } | undefined> {
  const pr = await readPullRequest(ref);

  if (!pr) {
    return undefined;
  }

  const verdict = judgeHandBack({ includeChecks, now: Date.now(), pr });

  if (verdict.waiting.length === 0 || Date.now() + POLL_MS > deadline) {
    return { pr, verdict };
  }

  await sleep(POLL_MS);
  return settleHandBack({ deadline, includeChecks, ref: { number: pr.number } });
}
