"use client";

import { useExtracted } from "next-intl";
import { useLessonPlayer } from "../lesson-player-context";
import { type LessonPlayerAnswer, type PlayableLibraryStep } from "../lesson-player-types";

type Option = { id: string; text: string };

function choiceOptions(step: PlayableLibraryStep | undefined): readonly Option[] {
  if (step?.kind === "hook" && step.content.variant === "guess") {
    return step.content.options;
  }

  if (step?.kind === "activity" && step.content.check.kind === "choice") {
    return step.content.check.options;
  }

  return [];
}

function situationReplays(step: PlayableLibraryStep): number | undefined {
  if (step.kind === "hook" && step.content.variant === "guess") {
    return step.content.situation?.replays;
  }

  return step.kind === "activity" ? step.content.situation?.replays : undefined;
}

function pickedOption(answer: LessonPlayerAnswer | undefined): string | null {
  if (answer?.kind === "hook") {
    return answer.optionId;
  }

  return answer?.kind === "activity" && answer.answer.kind === "choice"
    ? answer.answer.optionId
    : null;
}

/** On a way back, the option the learner picked at the decision it reopens, matched by its words. */
export function useLastMoveId(step: PlayableLibraryStep): string | null {
  const { state } = useLessonPlayer();
  const replays = situationReplays(step);

  if (replays === undefined) {
    return null;
  }

  const decision = Object.values(state.steps).find((item) => item.position === replays);
  const answer = decision ? state.answers[decision.id] : undefined;

  const pickedId = pickedOption(answer);
  const picked = choiceOptions(decision).find((option) => option.id === pickedId);
  return choiceOptions(step).find((option) => option.text === picked?.text)?.id ?? null;
}

/** The mark on the option a way back's learner picked last time, so they can try another. */
export function LastMoveMark() {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground text-sm font-normal">
      {t({
        description:
          "Small mark on one option when the lesson brings the learner back to a decision they already made: the option they picked that time, so they can try another.",
        message: "Last time",
      })}
    </span>
  );
}
