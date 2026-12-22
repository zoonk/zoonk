"use client";

import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { createContext, use, useEffect, useEffectEvent, useState } from "react";
import { useLessonPlayer, useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { usePlayerInteractionState } from "../../player-context";
import { numericDistance } from "../_utils/practice-controls";
import { activityRenderers } from "../activity-registry";
import { HintButton } from "./hint-surface";
import { useHintOffer } from "./use-hint-offer";

export const PracticeHintsContext = createContext<{
  button: React.ReactNode;
  chooseHint: (diagnosis: string | null) => string | null;
  hint: string | null;
  failed: () => void;
  milestone: (count: number) => void;
  personal: boolean;
} | null>(null);

export function usePracticeProgress(count: number, failed: boolean) {
  const hints = use(PracticeHintsContext);

  const record = useEffectEvent((moves: number, miss: boolean) => {
    hints?.milestone(moves);

    if (miss) {
      hints?.failed();
    }
  });

  useEffect(() => {
    record(count, failed);
  }, [count, failed]);
}

function offersSolution(step: PlayableLibraryStep | null) {
  return step?.kind === "activity" && step.offersSolution;
}

function canAsk(content: ActivityStepContent, repeating?: boolean) {
  return !repeating && activityRenderers[content.template].sandbox;
}

export function usePracticeHints({
  answer,
  content,
  stepId,
  distance,
  locked,
}: {
  answer: ActivityAnswer | null;
  content: ActivityStepContent;
  stepId: string;
  distance: (answer: ActivityAnswer | null) => number | undefined;
  locked: boolean;
}) {
  const { actions, screen, state } = useLessonPlayer();
  const { adapters } = useLessonPlayerConfig();
  const active = usePlayerInteractionState() === "active";

  const enabled =
    screen.step?.id === stepId &&
    screen.practice?.view === "exercise" &&
    !locked &&
    state.phase === "playing";

  const shown = state.revealed[stepId] ?? 0;
  const hints = content.practice?.hints ?? [];
  const [progress, setProgress] = useState(0);

  const count = hints.length;

  const personal = Boolean(
    canAsk(content, screen.practicingAgain) && adapters.hint && shown >= count,
  );

  const solution = shown >= count;
  const check = useCheckWhenAnswered(answer?.kind === "revealed");

  function distanceToGoal(value: ActivityAnswer | null) {
    return distance(value) ?? numericDistance(content, value);
  }

  const { offered } = useHintOffer({
    distance: progress > 0 ? -progress : distanceToGoal(answer),
    enabled: enabled && active && shown === 0,
    initialDistance: distanceToGoal(null),
    isRunning: false,
  });

  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (enabled && active && !shown && (offered || failed)) {
      actions.hintShown(stepId, 1);
    }
  }, [actions, active, enabled, failed, offered, shown, stepId]);

  function next() {
    if (!enabled) {
      return;
    }

    if (solution) {
      actions.selectAnswer(stepId, { answer: { kind: "revealed" }, kind: "activity" });
      check();
    } else {
      actions.hintShown(stepId, shown + 1);
    }
  }

  const hint = hints[shown - 1]?.text ?? null;

  return {
    button:
      !personal && (shown < count || offersSolution(screen.step)) ? (
        <HintButton
          practice
          disabled={!enabled}
          loading={false}
          offer={false}
          solution={solution}
          onClick={next}
        />
      ) : null,
    chooseHint: (diagnosis: string | null) => (shown === 1 ? (diagnosis ?? hint) : hint),
    failed: () => setFailed(true),
    hint,
    milestone: setProgress,
    personal,
  };
}
