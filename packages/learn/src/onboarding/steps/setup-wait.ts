import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { type GenerationFirstLesson, type GenerationRun } from "../../generation/generation-run";
import { type WaitStop } from "./wait-run";

export type SetupWait =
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

/**
 * Lesson 1 comes first: it's written before the rest of the plan, and starting it is what the
 * learner is here for. One who asked to tailor the plan is here for the plan. What the learner can
 * start wins over a stop; a screen still waiting, for the plan or for lesson 1 being written, shows
 * the stop and its retry.
 */
export function getSetupWait({
  firstLesson,
  plan,
  stop,
  tailor,
}: {
  firstLesson: GenerationFirstLesson | null;
  plan: PlanReadiness;
  stop: WaitStop | null;
  tailor: boolean;
}): SetupWait {
  const planDone = isPlanDone(plan);
  const status = firstLesson?.status ?? null;

  if (planDone && (tailor || status === null || status === "done" || status === "stopped")) {
    return { kind: "planReady" };
  }

  if (firstLesson && status === "ready") {
    return { kind: "lessonReady", lesson: firstLesson };
  }

  if (stop) {
    return { ...stop, kind: "stopped" };
  }

  if (status === "done" || status === "stopped") {
    return { kind: "plan", phase: plan.readingNotice ? "notice" : "building" };
  }

  if (status === "writing") {
    return { kind: "lesson", phase: "writing" };
  }

  return { kind: "lesson", phase: plan.readingNotice ? "notice" : "preparing" };
}

/** How long each kind's first lesson takes after its goal is made: the measured medians. */
const LESSON_ONE_SECONDS: Readonly<Record<GoalPathView["kind"], number>> = {
  exam: 240,
  explain: 120,
  language: 60,
  learn: 120,
};

export function getLessonOneSeconds(kind: GoalPathView["kind"]): number {
  return LESSON_ONE_SECONDS[kind];
}

/** When the run began, on this device's clock; undefined until it reports its first step. */
export function getRunStartedAt(run: GenerationRun | null): number | undefined {
  const times = Object.values(run?.stepTimes ?? {}).flatMap((step) => step?.started ?? []);
  return times.length > 0 ? Math.min(...times) + (run?.clockOffsetMs ?? 0) : undefined;
}
