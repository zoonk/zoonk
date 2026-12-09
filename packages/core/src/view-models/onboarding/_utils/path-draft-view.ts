import { type z } from "zod";
import { type GoalDraft } from "../../../goals/goal-contract";
import { type pathGoalDraftSchema } from "../../../goals/goal-path-contract";
import { type OnboardingDraftView, type UnderstoodGoalView } from "../onboarding-contract";
import { type pathOnboardingDraftViewSchema } from "../onboarding-view-schemas";

export type PathOnboardingDraftView = z.infer<typeof pathOnboardingDraftViewSchema>;

export function toPathGoalDraft({
  dailyMinutes: _dailyMinutes,
  details,
  targetDate,
  ...draft
}: GoalDraft): z.infer<typeof pathGoalDraftSchema> {
  const { studyTimeNote: _studyTimeNote, answered, ...rest } = details ?? {};

  return {
    ...draft,
    ...(details && {
      details: {
        ...rest,
        ...(Array.isArray(answered) && {
          answered: answered.filter(
            (step) => step !== "schedule" && (draft.kind === "exam" || step !== "targetDate"),
          ),
        }),
      },
    }),
    ...(draft.kind === "exam" && targetDate !== undefined && { targetDate }),
  };
}

function toPathGoal({ draft, suggested = [], ...goal }: UnderstoodGoalView) {
  return { ...goal, draft: toPathGoalDraft(draft), suggested };
}

export function toPathDraftView(view: OnboardingDraftView): PathOnboardingDraftView {
  const { understanding } = view;

  return {
    ...view,
    understanding:
      understanding?.status === "goals"
        ? { goals: understanding.goals.map(toPathGoal), status: "goals" }
        : understanding,
  };
}
