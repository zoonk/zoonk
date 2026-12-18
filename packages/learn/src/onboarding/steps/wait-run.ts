import { type OnboardingFirstLesson } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type PollStatus } from "../../_utils/use-poll";
import {
  type GenerationFailure,
  type GenerationFirstLesson,
  type GenerationRun,
} from "../../generation/generation-run";

export const WAITING_RUN: GenerationRun = { failure: null, status: "waiting", steps: {} };

type Poll = { restart: () => void; status: PollStatus };

function hasPollStopped(status: PollStatus): boolean {
  return status === "failed" || status === "timedOut";
}

export function getWaitRun({ poll, run }: { poll: Poll; run: GenerationRun }): GenerationRun {
  if (hasPollStopped(poll.status)) {
    return { ...run, failure: "connection", retry: poll.restart, status: "failed" };
  }

  return run;
}

/** A run that failed or never started waits for its "Try again"; a lost connection doesn't. */
export function isRunStopped(run: GenerationRun | null): boolean {
  return run?.status === "failed" && run.failure !== "connection";
}

/** The run's plan exists, so what waits on it can ask now instead of at its next check. */
export function isPlanMade(run: GenerationRun | null): boolean {
  return run?.steps.createPlan === "completed";
}

export type WaitStop = { failure: GenerationFailure; retry?: () => void };

/**
 * The read names lesson 1: a level answered since the run wrote one can take it off the goal. The
 * run says what changed since for that lesson, so a lesson either calls ready is ready, and one the
 * read calls done stays done when the stream replays its `firstLessonReady`.
 */
export function getFirstLesson({
  read,
  readGenerationId,
  run,
}: {
  read: OnboardingFirstLesson | null;
  readGenerationId?: string | null;
  run: GenerationRun | null;
}): GenerationFirstLesson | null {
  const saved: OnboardingFirstLesson | null =
    read?.status === "stopped" && run?.id && run.id !== readGenerationId
      ? { ...read, status: "writing" }
      : read;

  const live = run?.firstLesson;

  if (!live || !saved || saved.id !== live.id) {
    return saved;
  }

  if (saved.status === "done" || saved.status === "ready") {
    return saved;
  }

  if (live.status === "done" || live.status === "ready") {
    return live;
  }

  return saved;
}

function isPlayable(lesson: Pick<OnboardingFirstLesson, "status"> | null | undefined): boolean {
  return lesson?.status === "ready" || lesson?.status === "done";
}

/**
 * The run named a lesson the read didn't, or called it playable first, so the goal is read again:
 * the read also says whether a required question comes before it.
 */
export function getUnreadLesson({
  read,
  run,
}: {
  read: OnboardingFirstLesson | null;
  run: GenerationRun | null;
}): string | null {
  const live = run?.firstLesson;
  const news = live && (live.id !== read?.id || (isPlayable(live) && !isPlayable(read)));
  return news ? `${live.id}:${live.status}` : null;
}

/**
 * The notice is read apart from the run, so its wait stops when its own answers stop coming or the
 * run stopped, not when the run's updates do.
 */
export function getNoticeStop({
  poll,
  run,
}: {
  poll: Poll;
  run: GenerationRun | null;
}): WaitStop | null {
  if (hasPollStopped(poll.status)) {
    return { failure: "connection", retry: poll.restart };
  }

  return run && isRunStopped(run)
    ? { failure: run.failure ?? "generation", retry: run.retry }
    : null;
}

export function getRunStop(run: GenerationRun | null): WaitStop | null {
  return run?.status === "failed"
    ? { failure: run.failure ?? "generation", retry: run.retry }
    : null;
}
