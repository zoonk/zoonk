import { type z } from "zod";
import { type OnboardingDraftView, type UnderstoodGoalView } from "../onboarding-contract";
import { type pathOnboardingDraftViewSchema } from "../onboarding-view-schemas";

export type PathOnboardingDraftView = z.infer<typeof pathOnboardingDraftViewSchema>;

function toPathGoal({
  draft: { dailyMinutes: _dailyMinutes, details, targetDate, ...draft },
  suggested = [],
  ...goal
}: UnderstoodGoalView) {
  const { studyTimeNote: _studyTimeNote, answered, ...rest } = details ?? {};

  return {
    ...goal,
    draft: {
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
    },
    suggested,
  };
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
