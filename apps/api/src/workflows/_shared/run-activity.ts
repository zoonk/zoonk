import { StreamExpiredError } from "@workflow/errors";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { getRun } from "workflow/api";
import { RunExpiredError, WorkflowRunNotFoundError } from "workflow/errors";
import { getWorld } from "workflow/runtime";
import { finishStalledGoalRebuild } from "../goals/cancel-stalled-rebuild";

/**
 * Every step attempt records its start and end, and none outlasts a function's longest run (under
 * 15 minutes), so a run quiet for twice that stopped without ending, as a crash or restart leaves it.
 * A run that waits records until when: a sleep, a sleep beside a hook (`waitForAnswer`) or a step's
 * scheduled retry.
 */
const STALLED_AFTER_MS = 30 * 60 * 1000;

const ACTIVE_STATUSES = new Set(["pending", "running"]);

/**
 * The local world's queue lives in memory and nothing re-enqueues its runs, so a run quiet since
 * the dev server started was killed by a restart. The Vercel world's queue survives restarts.
 */
function getDevServerStart(): number | null {
  if (process.env.NODE_ENV !== "development") {
    return null;
  }

  return Date.now() - process.uptime() * 1000;
}

type LastSign = { recordedAt: number; resumeAt: number };

type World = Awaited<ReturnType<typeof getWorld>>;
type RunEvent = Awaited<ReturnType<World["events"]["list"]>>["data"][number];

type RunActivity = "alive" | "ended" | "unknown";

type RunState =
  | { activity: "alive" | "ended"; stalled: boolean; status: string }
  | { activity: "ended"; stalled: false; status: null };

const MISSING = { activity: "ended", stalled: false, status: null } as const;

/**
 * Null once the run's data passed storage retention, which Workflow reaches days after a run ends
 * while still reporting its status. Any other failure throws.
 */
export async function readUnlessExpired<T>(read: () => Promise<T>): Promise<T | null> {
  const { data, error } = await safeAsync(read);

  if (RunExpiredError.is(error) || StreamExpiredError.is(error)) {
    return null;
  }

  if (error) {
    throw error;
  }

  return data;
}

/** Completed, failed or cancelled: the run writes nothing more. */
export function hasRunEnded(status: string): boolean {
  return !ACTIVE_STATUSES.has(status);
}

function readResumeAt(event: RunEvent): number {
  if (event.eventType === "wait_created") {
    return event.eventData.resumeAt.getTime();
  }

  if (event.eventType === "step_retrying") {
    return event.eventData.retryAfter?.getTime() ?? 0;
  }

  return 0;
}

async function readLastSign(runId: string): Promise<LastSign | null> {
  const world = await getWorld();

  const { data } = await world.events.list({
    pagination: { limit: 1, sortOrder: "desc" },
    resolveData: "none",
    runId,
  });

  const [event] = data;

  if (!event) {
    return null;
  }

  return { recordedAt: event.createdAt.getTime(), resumeAt: readResumeAt(event) };
}

async function isStalled(runId: string): Promise<boolean> {
  const sign = await readLastSign(runId);

  if (!sign) {
    return false;
  }

  const serverStart = getDevServerStart();
  const lastSign = Math.max(sign.recordedAt, sign.resumeAt);

  return (
    (serverStart !== null && sign.recordedAt < serverStart) ||
    Date.now() - lastSign > STALLED_AFTER_MS
  );
}

async function classifyRun(runId: string, status: string): Promise<RunState> {
  const stalled = ACTIVE_STATUSES.has(status) && (await isStalled(runId));
  return { activity: stalled || hasRunEnded(status) ? "ended" : "alive", stalled, status };
}

async function readState(runId: string): Promise<RunState> {
  const run = getRun(runId);
  return (await run.exists) ? classifyRun(runId, await run.status) : MISSING;
}

/** A run that can't be read throws, so its caller's step retries or its route reports it. */
export async function readRunState(runId: string): Promise<RunState> {
  const { data, error } = await safeAsync(() => readState(runId));

  if (WorkflowRunNotFoundError.is(error)) {
    return MISSING;
  }

  if (error) {
    throw error;
  }

  return data;
}

/**
 * A stalled run is cancelled before it reads as ended, so a caller can release its claim knowing it
 * won't resume. A run that can't be read is `unknown`, and the caller keeps following it.
 */
export async function settleRunActivity(runId: string): Promise<RunActivity> {
  const { data, error } = await safeAsync(() => stopStalledRun(runId));

  if (error) {
    logWarning("[run-activity] A run couldn't be read, so its caller keeps following it:", error);
    return "unknown";
  }

  return data.activity;
}

/** `settleRunActivity` for a read that changes nothing: a stalled run reads as ended, unstopped. */
export async function readRunActivity(runId: string): Promise<RunActivity> {
  const { data, error } = await safeAsync(() => readRunState(runId));

  if (error) {
    logWarning("[run-activity] A run couldn't be read, so its caller keeps following it:", error);
    return "unknown";
  }

  return data.activity;
}

export async function isRunActive(runId: string): Promise<boolean> {
  const state = await readRunState(runId);
  return state.activity === "alive";
}

export async function readClientRunStatus(runId: string): Promise<string | null> {
  const { stalled, status } = await readRunState(runId);
  return stalled ? "failed" : status;
}

export async function readClientRun(runId: string) {
  const { data, error } = await safeAsync(async () => {
    const world = await getWorld();
    const run = await world.runs.get(runId, { resolveData: "none" });
    const { stalled } = await classifyRun(runId, run.status);

    return { status: stalled ? "failed" : run.status, workflowName: run.workflowName };
  });

  if (WorkflowRunNotFoundError.is(error)) {
    return { outcome: "missing" } as const;
  }

  if (error) {
    throw error;
  }

  return { outcome: "found", ...data } as const;
}

export async function stopStalledRun(runId: string): Promise<RunState> {
  const state = await readRunState(runId);

  if (state.stalled) {
    await finishStalledGoalRebuild(runId);

    await getRun(runId).cancel({
      cancelReason:
        "Stalled: no progress for 30 minutes, or since the development server restarted.",
    });
  }

  return state;
}
