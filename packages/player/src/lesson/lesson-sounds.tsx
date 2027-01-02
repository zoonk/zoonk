"use client";

import { playSound, preloadSounds } from "@zoonk/ui/lib/sounds";
import { useEffect, useRef } from "react";
import { isDrawnBoard } from "./_utils/drawn-steps";
import { isSolution } from "./_utils/lesson-steps";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";

export function LessonSounds() {
  const { soundsEnabled } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();
  const missedTry = state.missedTry !== null;
  const previousPhase = useRef(state.phase);
  const previouslyMissed = useRef(missedTry);
  const stepId = screen.step?.id;
  const answer = stepId ? state.answers[stepId] : undefined;
  const revealed = isSolution(answer);

  const isCorrect =
    stepId &&
    !revealed &&
    answer?.kind !== "said" &&
    !isDrawnBoard(screen.step ?? undefined) &&
    !(screen.practice && !state.results[stepId]?.checked)
      ? state.results[stepId]?.isCorrect
      : undefined;

  useEffect(() => {
    preloadSounds(["select", "right", "miss", "done"]);
  }, []);

  useEffect(() => {
    const phaseChanged = previousPhase.current !== state.phase;
    previousPhase.current = state.phase;

    if (!phaseChanged || state.reviewing) {
      return;
    }

    if (state.phase === "completed") {
      playSound("done", { silent: !soundsEnabled });
    } else if (state.phase === "feedback" && isCorrect !== undefined) {
      playSound(isCorrect ? "right" : "miss", { silent: !soundsEnabled });
    }
  }, [isCorrect, soundsEnabled, state.phase, state.reviewing]);

  useEffect(() => {
    const justMissed = missedTry && !previouslyMissed.current;
    previouslyMissed.current = missedTry;

    // A reopened lesson brings its miss back before the learner does anything.
    if (justMissed && state.engaged) {
      playSound("miss", { silent: !soundsEnabled });
    }
  }, [missedTry, soundsEnabled, state.engaged]);

  return null;
}
