import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { vi } from "vitest";
import { type PlanActions, type PlanGoal } from "../../../learn/src/plan/plan-context";

export const COURSE_GOAL: PlanGoal = {
  displayName: "Learn Spanish",
  kind: "learn",
  timeZone: "UTC",
};

export const EXAM_GOAL: PlanGoal = { displayName: "ENEM", kind: "exam", timeZone: "UTC" };

export const PATH_PLAN: PlanPathView = {
  access: { mocksRequirePlus: false },
  areas: [],
  bases: {
    items: [
      {
        area: "Algebra",
        choice: "quick",
        choices: ["deep", "essential", "quick", "skip"],
        lessons: { deep: 12, essential: 4, quick: 1 },
        name: "Fractions",
        neededFor: ["Equations"],
        skillId: "fractions",
        studied: false,
      },
    ],
    knownCount: 0,
  },
  changes: [],
  course: null,
  examChoices: [],
  examDate: null,
  examDocument: "notice",
  focusTest: null,
  goalId: "01a11014-0000-7000-8000-0000000000f1",
  keepsStudying: false,
  languageAim: null,
  next: null,
  notice: null,
  numbers: { known: 0, studied: 0, total: 40 },
  ownLevel: null,
  pendingRedos: [],
  planId: "01a11014-0000-7000-8000-0000000000f2",
  ready: true,
  skipped: { lessons: 0, rows: [] },
  stages: [],
  state: null,
  steering: {
    difficultyBias: "standard",
    lessonsStudied: 0,
    mocks: null,
    practice: { amount: "usual", until: null },
    review: { off: false, until: null },
    skippedActivities: [],
  },
  tools: [],
  writtenPractice: null,
};

export const EXAM_PLAN: PlanPathView = {
  ...PATH_PLAN,
  bases: null,
  examDate: {
    date: null,
    earlierNotice: false,
    estimated: false,
    namedMonth: false,
    noSitting: null,
    noticeDay: null,
    over: false,
  },
};

/** A change's answer waits until the test releases it. */
export function holdPlanChange(overrides: Partial<PlanActions> = {}) {
  const held = Promise.withResolvers<Awaited<ReturnType<PlanActions["change"]>>>();
  const change = vi.fn<PlanActions["change"]>(() => held.promise);

  const actions: PlanActions = {
    addBack: async () => ({ onboardingMissions: null }),
    adviseOnBases: async () => null,
    change,
    chooseExamOption: async () => null,
    chooseTools: async () => null,
    decide: async () => null,
    preview: async () => null,
    ...overrides,
  };

  return {
    actions,
    change,
    releaseChange: () => held.resolve({ change: null, status: "applied" }),
  };
}
