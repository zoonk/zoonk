import {
  ONBOARDING_MISSIONS,
  ONBOARDING_MISSION_KEYS,
  type OnboardingMissionKey,
  type OnboardingStepKey,
} from "../catalog";
import { type OnboardingState } from "../onboarding-missions-contract";

/** `done` holds done steps and, from its first completion, each finished mission. */
export type MissionRecord = { done: readonly string[]; skipped: readonly string[] };

type StepState = { key: OnboardingStepKey; state: OnboardingState };

export type MissionState = {
  done: number;
  key: OnboardingMissionKey;
  state: OnboardingState;
  steps: StepState[];
  total: number;
};

/** Steps that don't exist for this learner, such as an essay when none of their exams has writing. */
export type MissingSteps = ReadonlySet<OnboardingStepKey>;

function readStepState({
  mission,
  record,
  step,
}: {
  mission: OnboardingMissionKey;
  record: MissionRecord;
  step: OnboardingStepKey;
}): OnboardingState {
  if (record.done.includes(step)) {
    return "done";
  }

  return record.skipped.includes(step) || record.skipped.includes(mission) ? "skipped" : "open";
}

function readMissionState(steps: readonly StepState[]): OnboardingState {
  if (steps.every(({ state }) => state === "done")) {
    return "done";
  }

  return steps.some(({ state }) => state === "open") ? "open" : "skipped";
}

/**
 * Earned beats skipped: a step done after its mission was skipped still counts as done. A mission
 * finished once stays finished with the steps it was finished with, whatever steps apply later.
 */
export function toMissionStates({
  missing,
  record,
}: {
  missing: MissingSteps;
  record: MissionRecord;
}): MissionState[] {
  return ONBOARDING_MISSION_KEYS.map((key) => {
    const finished = record.done.includes(key);

    const steps = ONBOARDING_MISSIONS[key]
      .filter((step) => (finished ? record.done.includes(step) : !missing.has(step)))
      .map((step) => ({ key: step, state: readStepState({ mission: key, record, step }) }));

    return {
      done: steps.filter(({ state }) => state === "done").length,
      key,
      state: readMissionState(steps),
      steps,
      total: steps.length,
    };
  });
}

export function isResolved(missions: readonly Pick<MissionState, "state">[]): boolean {
  return missions.every(({ state }) => state !== "open");
}

/** Missions done in `after` that weren't in `before`. */
export function listFinishedMissions({
  after,
  before,
}: {
  after: readonly MissionState[];
  before: readonly MissionState[];
}): OnboardingMissionKey[] {
  return after.flatMap(({ key, state }) =>
    state === "done" && before.find((mission) => mission.key === key)?.state !== "done" ? key : [],
  );
}
