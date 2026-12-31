import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type StepStreamMessage } from "@zoonk/core/workflows/steps";

export type GenerationStepState = "completed" | "started";

/** Milliseconds on the server's clock. */
export type GenerationStepTimes = Partial<Record<GenerationStepState, number>>;

/** `connection`: the updates stopped, though the run may still be working. */
export type GenerationFailure = "connection" | "generation" | "notStarted";

export type GenerationFirstLesson = {
  id: string;
  /** What makes someone want to open it, in a sentence. */
  line?: string | null;
  minutes: number;
  picture?: LessonIcon | null;
  status: "done" | "ready" | "stopped" | "writing";
  title: string;
};

export type GenerationRun = {
  ended?: boolean;
  id?: string | null;
  /** This device's clock minus the server's. */
  clockOffsetMs?: number;
  failure: GenerationFailure | null;
  /** Why the run says it failed. Not there for one that stopped without saying. */
  failureReason?: StepStreamMessage["reason"];
  firstLesson?: GenerationFirstLesson;
  retry?: () => void;
  /** The newest skill the run's skill graph wrote, while it writes them. */
  skillName?: string;
  status: "failed" | "following" | "ready" | "waiting";
  stepTimes?: Partial<Record<string, GenerationStepTimes>>;
  steps: Partial<Record<string, GenerationStepState>>;
};

/**
 * A run that failed for good: nothing is being made, so its wait offers Try again. A
 * lost connection only pauses a run, which may still finish.
 */
export function hasStopped(run: Pick<GenerationRun, "failure" | "status">): boolean {
  return run.status === "failed" && run.failure !== "connection";
}

/** A wait held once ready shows the work as done: every row checked, the clocks stopped, the bar full. */
export function isFollowing(run: GenerationRun): boolean {
  return run.status === "waiting" || run.status === "following";
}

/** Only the lesson's readiness says whether its writing stopped, so a lesson's wait shows a stopped run as working. */
export function toAwaitedRun(run: GenerationRun): GenerationRun {
  return hasStopped(run) ? { ...run, failure: null, retry: undefined, status: "following" } : run;
}

export const UNNAMED_RUN: GenerationRun = { failure: null, status: "waiting", steps: {} };
