import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { type LessonLimit } from "../../_components/help-limit-notice";
import { type GenerationFirstLesson, type GenerationRun } from "../../generation/generation-run";
import { type WaitStop } from "./wait-run";

export type SetupWait =
  | { kind: "held"; lesson: GenerationFirstLesson | null; limit: LessonLimit }
  | { kind: "lesson"; phase: "notice" | "preparing" | "writing" }
  | { kind: "lessonReady"; lesson: GenerationFirstLesson }
  | { kind: "plan"; phase: "building" | "notice" }
  | { kind: "planReady" }
  | (WaitStop & { kind: "stopped" });

export function isReadingNotice(wait: SetupWait): boolean {
  return (wait.kind === "lesson" || wait.kind === "plan") && wait.phase === "notice";
}

export type PlanReadiness = { readingNotice: boolean; ready: boolean };

/** For a screen that only waits for lesson 1, whatever the rest of the plan is on. */
export const NO_PLAN: PlanReadiness = { readingNotice: false, ready: false };

function isPlanDone({ readingNotice, ready }: PlanReadiness): boolean {
  return ready && !readingNotice;
}

function isLessonOver(status: GenerationFirstLesson["status"] | null): boolean {
  return status === "done" || status === "stopped";
}

export function getSetupWait({
  firstLesson,
  limit = null,
  plan,
  planRevealed = false,
  stop,
}: {
  firstLesson: GenerationFirstLesson | null;
  /** What holds lesson 1, so nothing here is worth waiting for. */
  limit?: LessonLimit | null;
  plan: PlanReadiness;
  planRevealed?: boolean;
  stop: WaitStop | null;
}): SetupWait {
  const planDone = isPlanDone(plan);
  const status = firstLesson?.status ?? null;

  if (limit && !(planDone && planRevealed)) {
    return { kind: "held", lesson: firstLesson, limit };
  }

  if (planDone && (planRevealed || status === null || isLessonOver(status))) {
    return { kind: "planReady" };
  }

  if (firstLesson && status === "ready") {
    return { kind: "lessonReady", lesson: firstLesson };
  }

  if (stop) {
    return { ...stop, kind: "stopped" };
  }

  if (isLessonOver(status)) {
    return { kind: "plan", phase: plan.readingNotice ? "notice" : "building" };
  }

  if (status === "writing") {
    return { kind: "lesson", phase: "writing" };
  }

  return { kind: "lesson", phase: plan.readingNotice ? "notice" : "preparing" };
}

const SECONDS_PER_MINUTE = 60;

/** How long each kind's first lesson usually takes after its goal is made. */
const LESSON_ONE_SECONDS: Readonly<Record<GoalView["kind"], number>> = {
  exam: 240,
  explain: 120,
  language: 120,
  learn: 120,
};

export function getLessonOneSeconds(
  kind: GoalView["kind"],
  preparationMinutes: number | null,
): number {
  return Math.max(LESSON_ONE_SECONDS[kind], (preparationMinutes ?? 0) * SECONDS_PER_MINUTE);
}

/** When the run began, on this device's clock; undefined until it reports its first step. */
export function getRunStartedAt(run: GenerationRun | null): number | undefined {
  const times = Object.values(run?.stepTimes ?? {}).flatMap((step) => step?.started ?? []);
  return times.length > 0 ? Math.min(...times) + (run?.clockOffsetMs ?? 0) : undefined;
}
