export const FOCUS_TEST_GOAL_PARAM = "goal";

export function getGoalFocusTestHref(goalId: string) {
  return `/focus-test?${FOCUS_TEST_GOAL_PARAM}=${goalId}` as const;
}

export function getChooseFocusHref(goalId: string) {
  return `/plan?focus=choose&goal=${goalId}` as const;
}

export function getPlanFocusTestHref(goalId: string) {
  return `${getGoalFocusTestHref(goalId)}&from=plan` as const;
}
