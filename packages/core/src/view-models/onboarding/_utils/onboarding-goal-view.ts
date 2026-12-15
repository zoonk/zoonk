import { type GoalKind } from "@zoonk/db/enums";
import { type GoalView } from "../../../goals/goal-contract";
import { asksContentCountry, getAnsweredQuestions } from "../onboarding-steps";

/**
 * A goal can hold answers to questions it no longer takes, such as the home country a general
 * topic's card carried or a date asked before only exams asked one.
 */
function takesAnswer({
  details,
  kind,
  question,
}: {
  details: GoalView["details"];
  kind: GoalKind;
  question: string;
}): boolean {
  switch (question) {
    case "contentCountry":
      return asksContentCountry({ details, kind });
    case "reason":
      return kind === "language";
    case "targetDate":
      return kind === "exam";
    default:
      return true;
  }
}

/** Back returns to every answered question, so it's sent only those the goal would take again. */
export function toOnboardingGoalView({ kind, view }: { kind: GoalKind; view: GoalView }): GoalView {
  const answered = getAnsweredQuestions(view.details);

  const kept = answered.filter((question) =>
    takesAnswer({ details: view.details, kind, question }),
  );

  if (kept.length === answered.length) {
    return view;
  }

  return { ...view, details: { ...view.details, answered: kept } };
}
