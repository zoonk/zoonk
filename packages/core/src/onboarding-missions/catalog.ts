export const ONBOARDING_MISSION_KEYS = [
  "firstSteps",
  "studyTools",
  "practice",
  "courses",
  "languages",
  "exams",
] as const;

export type OnboardingMissionKey = (typeof ONBOARDING_MISSION_KEYS)[number];

/** Each mission's steps, in the order the learner meets them. */
export const ONBOARDING_MISSIONS = {
  courses: ["courseGoal", "placement", "chapterTest"],
  exams: ["examGoal", "focus", "mock"],
  firstSteps: ["goal", "personalize", "lesson", "plan"],
  languages: ["languageGoal", "call", "pronunciation", "levelTest"],
  practice: ["review", "mistakes", "challenge"],
  studyTools: ["askBuddy", "explain", "mindMap", "saveLesson", "upload", "editPlan"],
} as const satisfies Record<OnboardingMissionKey, readonly string[]>;

export type OnboardingStepKey = (typeof ONBOARDING_MISSIONS)[OnboardingMissionKey][number];

export const ONBOARDING_STEP_KEYS: OnboardingStepKey[] = ONBOARDING_MISSION_KEYS.flatMap(
  (mission) => ONBOARDING_MISSIONS[mission],
);

/** Steps no mission has any more, which apps built from v2.13.0 can still send to skip. */
const RETIRED_STEP_KEYS = ["essay", "pathPractice"] as const;

export const ONBOARDING_SKIP_KEYS = [
  ...ONBOARDING_MISSION_KEYS,
  ...ONBOARDING_STEP_KEYS,
  ...RETIRED_STEP_KEYS,
] as const;

export type OnboardingSkipKey = (typeof ONBOARDING_SKIP_KEYS)[number];

export function isOnboardingMissionKey(key: string): key is OnboardingMissionKey {
  return Object.hasOwn(ONBOARDING_MISSIONS, key);
}

/** The steps of a mission, as plain keys for comparing with stored ones. */
export function listMissionSteps(mission: OnboardingMissionKey): readonly string[] {
  return ONBOARDING_MISSIONS[mission];
}
