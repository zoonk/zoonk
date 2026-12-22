import { type GoalKind } from "@zoonk/db";
import { listStopsLeft } from "../../sessions/missions/pick-goal-missions";
import { type GoalAgenda, type StopKind } from "../../stops/goal-next-contract";
import { type OnboardingMissionKey, type OnboardingStepKey } from "../catalog";
import { type StepBlocker, type StepOpens } from "../onboarding-missions-contract";

export type TargetGoal = {
  id: string;
  kind: GoalKind;
  planReady: boolean;
  planRevealed: boolean;
  /** No written question can test what's played, so no test step opens on it. */
  playsInstrument: boolean;
};

/** What decides where each step leads: read once, before the steps are mapped. */
export type TargetFacts = {
  /** The goal the learner is on; its stops lead the path steps. */
  current: TargetGoal | null;
  /** Active study goals, latest first. */
  goals: readonly TargetGoal[];
  hasMistakes: boolean;
  isGuest: boolean;
  profileQuestionsLeft: boolean;
  /** The current goal still has optional questions its setup asks when tailored. */
  setupQuestionsLeft: boolean;
  /** The current goal's stops left today, when its plan has them. */
  stops: GoalAgenda | null;
};

type Target = { blockedBy: StepBlocker } | { opens: StepOpens };

const STEP_STOPS: Partial<Record<OnboardingStepKey, readonly StopKind[]>> = {
  call: ["call"],
  challenge: ["trickster"],
  essay: ["essay"],
  lesson: ["lesson"],
  mock: ["mock"],
  pathPractice: ["practice", "test"],
  review: ["review"],
  saveLesson: ["lesson"],
};

const MISSION_GOAL_KINDS: Partial<Record<OnboardingMissionKey, GoalKind>> = {
  courses: "learn",
  exams: "exam",
  languages: "language",
};

export function getMissionGoalKind(mission: OnboardingMissionKey): GoalKind | null {
  return MISSION_GOAL_KINDS[mission] ?? null;
}

/** The current goal when it's of `kind`, otherwise their latest one that is. */
function findGoal(facts: TargetFacts, kind?: GoalKind): TargetGoal | null {
  if (facts.current && (!kind || facts.current.kind === kind)) {
    return facts.current;
  }

  return facts.goals.find((goal) => !kind || goal.kind === kind) ?? null;
}

function findStop(facts: TargetFacts, step: OnboardingStepKey): StepOpens | null {
  const kinds = STEP_STOPS[step];

  if (!kinds || !facts.stops || !facts.current) {
    return null;
  }

  const stop = listStopsLeft(facts.stops).find(
    (left) => kinds.includes(left.kind) && left.status !== "later",
  );

  return stop ? { goalId: facts.current.id, kind: "stop", stopKey: stop.key } : null;
}

function onGoal(
  facts: TargetFacts,
  kind: GoalKind | undefined,
  opens: (goalId: string) => StepOpens,
): Target {
  const goal = findGoal(facts, kind);
  return goal ? { opens: opens(goal.id) } : { blockedBy: "goal" };
}

function onPath(facts: TargetFacts, step: OnboardingStepKey, kind?: GoalKind): Target {
  const stop = (!kind || facts.current?.kind === kind) && findStop(facts, step);

  if (stop) {
    return { opens: stop };
  }

  return findGoal(facts, kind) ? { blockedBy: "notYet" } : { blockedBy: "goal" };
}

/** A test needs a course with questions to ask. */
function onTestedCourse(facts: TargetFacts, opens: (goalId: string) => StepOpens): Target {
  const goals = facts.goals.filter((goal) => !goal.playsInstrument);
  const current = facts.current?.playsInstrument ? null : facts.current;
  return onGoal({ ...facts, current, goals }, "learn", opens);
}

function toPlanTarget(facts: TargetFacts, needsRevealed: boolean): Target {
  const goal = [facts.current, ...facts.goals].find(
    (candidate) => candidate?.planReady && (!needsRevealed || candidate.planRevealed),
  );

  return goal ? { opens: { goalId: goal.id, kind: "plan" } } : { blockedBy: "notYet" };
}

function toPersonalizeTarget(facts: TargetFacts): Target {
  const goal = facts.current;

  if (goal && facts.setupQuestionsLeft) {
    return { opens: { goalId: goal.id, kind: "setup" } };
  }

  return facts.profileQuestionsLeft ? { opens: { kind: "aboutYou" } } : { blockedBy: "notYet" };
}

function toNewGoalTarget(facts: TargetFacts, goalKind: "exam" | "language" | "learn"): Target {
  return facts.isGuest ? { blockedBy: "account" } : { opens: { goalKind, kind: "newGoal" } };
}

function toLessonTarget(facts: TargetFacts, step: OnboardingStepKey): Target {
  const stop = findStop(facts, step);

  if (stop) {
    return { opens: stop };
  }

  return onGoal(facts, undefined, (goalId) => ({ goalId, kind: "goal" }));
}

function toMockTarget(facts: TargetFacts): Target {
  const stop = facts.current?.kind === "exam" && findStop(facts, "mock");

  if (stop) {
    return { opens: stop };
  }

  return onGoal(facts, "exam", (goalId) => ({ goalId, kind: "mockChooser" }));
}

const STEP_TARGETS: Record<OnboardingStepKey, (facts: TargetFacts) => Target> = {
  askBuddy: (facts) => (facts.isGuest ? { blockedBy: "account" } : { opens: { kind: "buddy" } }),
  call: (facts) => (facts.isGuest ? { blockedBy: "account" } : onPath(facts, "call", "language")),
  challenge: (facts) => onPath(facts, "challenge"),
  chapterTest: (facts) => onTestedCourse(facts, (goalId) => ({ goalId, kind: "chapterTest" })),
  courseGoal: (facts) => toNewGoalTarget(facts, "learn"),
  editPlan: (facts) => toPlanTarget(facts, true),
  essay: (facts) => onPath(facts, "essay", "exam"),
  examGoal: (facts) => toNewGoalTarget(facts, "exam"),
  explain: () => ({ opens: { goalKind: "explain", kind: "newGoal" } }),
  focus: (facts) => onGoal(facts, "exam", (goalId) => ({ goalId, kind: "examFocus" })),
  goal: () => ({ opens: { goalKind: "learn", kind: "newGoal" } }),
  languageGoal: (facts) => toNewGoalTarget(facts, "language"),
  lesson: (facts) => toLessonTarget(facts, "lesson"),
  levelTest: (facts) => onGoal(facts, "language", (goalId) => ({ goalId, kind: "levelTest" })),
  mindMap: () => ({ opens: { kind: "mindMaps" } }),
  mistakes: (facts) =>
    facts.hasMistakes ? { opens: { kind: "mistakes" } } : { blockedBy: "notYet" },
  mock: (facts) => toMockTarget(facts),
  pathPractice: (facts) => onPath(facts, "pathPractice"),
  personalize: (facts) => toPersonalizeTarget(facts),
  placement: (facts) => onTestedCourse(facts, (goalId) => ({ goalId, kind: "placement" })),
  plan: (facts) => toPlanTarget(facts, false),
  pronunciation: (facts) =>
    onGoal(facts, "language", (goalId) => ({ goalId, kind: "pronunciation" })),
  review: (facts) => onPath(facts, "review"),
  saveLesson: (facts) => toLessonTarget(facts, "saveLesson"),
  upload: (facts) => onGoal(facts, undefined, (goalId) => ({ goalId, kind: "upload" })),
};

/** Where an open step leads, or why it can't be done now. */
export function toStepTarget(facts: TargetFacts, step: OnboardingStepKey): Target {
  return STEP_TARGETS[step](facts);
}
