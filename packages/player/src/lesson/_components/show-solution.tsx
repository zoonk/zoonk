import { Button } from "@zoonk/ui/components/button";
import { EyeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLessonPlayer } from "../lesson-player-context";
import { useCheckWhenAnswered } from "../use-check-when-answered";

/** The way on for a learner stuck on a practice's own tool. What it shows is never graded. */
export function ShowSolution({ disabled, stepId }: { disabled: boolean; stepId: string }) {
  const t = useExtracted();
  const { actions, state } = useLessonPlayer();
  const answer = state.answers[stepId];
  const step = state.steps[stepId];

  const check = useCheckWhenAnswered(
    answer?.kind === "activity" && answer.answer.kind === "revealed",
  );

  if (step?.kind !== "activity" || !step.offersSolution) {
    return null;
  }

  return (
    <Button
      className="self-start"
      disabled={disabled || state.phase !== "playing"}
      edge="start"
      icon={<EyeIcon aria-hidden="true" />}
      onClick={() => {
        actions.selectAnswer(stepId, { answer: { kind: "revealed" }, kind: "activity" });
        check();
      }}
      size="sm"
      variant="ghost"
    >
      {t("Show solution")}
    </Button>
  );
}
