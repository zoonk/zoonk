import { Button } from "@zoonk/ui/components/button";
import { EyeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLessonPlayer } from "../lesson-player-context";
import { useCheckWhenAnswered } from "../use-check-when-answered";

/**
 * Shows the solution and checks it. Kept by the practice's view, since a tool still loading draws
 * its own copy of the button, which is gone once the tool is.
 */
export function useShowSolution(stepId: string): () => void {
  const { actions, state } = useLessonPlayer();
  const answer = state.answers[stepId];

  const check = useCheckWhenAnswered(
    answer?.kind === "activity" && answer.answer.kind === "revealed",
  );

  return () => {
    actions.selectAnswer(stepId, { answer: { kind: "revealed" }, kind: "activity" });
    check();
  };
}

/** The way on for a learner stuck on a practice's own tool. What it shows is never graded. */
export function ShowSolution({
  disabled,
  onShow,
  stepId,
}: {
  disabled: boolean;
  onShow: () => void;
  stepId: string;
}) {
  const t = useExtracted();
  const { state } = useLessonPlayer();
  const step = state.steps[stepId];

  if (step?.kind !== "activity" || !step.offersSolution) {
    return null;
  }

  return (
    <Button
      className="self-start"
      disabled={disabled || state.phase !== "playing"}
      edge="start"
      icon={<EyeIcon aria-hidden="true" />}
      onClick={onShow}
      size="sm"
      variant="ghost"
    >
      {t("Show solution")}
    </Button>
  );
}
