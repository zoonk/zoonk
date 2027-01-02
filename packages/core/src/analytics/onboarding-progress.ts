type OnboardingStage =
  | "attempt_linked"
  | "goal_created"
  | "question_shown"
  | "question_answered"
  | "run_step"
  /** `step` is the last moment shown, `status` whether the learner reached the end (`told`) or `skipped`. */
  | "how_it_works_closed"
  | "first_scene_visible"
  | "first_answer";

export type OnboardingProgress = {
  at: number;
  goal_id: string | null;
  stage: OnboardingStage;
  attempt_id?: string;
  onboarding_id?: string;
  question?: string;
  step?: string;
  status?: string;
  lesson_id?: string;
  cache?: "cold" | "warm";
};
