"use client";

import { isSituationStep } from "@zoonk/core/lesson-player/lesson-run";
import { playSound, preloadSounds } from "@zoonk/ui/lib/sounds";
import { useEffect, useRef } from "react";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";

export function LessonSounds() {
  const { soundsEnabled } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();
  const previousPhase = useRef(state.phase);
  const missedTry = state.missedTry !== null;
  const { step } = screen;
  const counts = step !== null && !isSituationStep(step);
  const isCorrect = counts ? state.results[step.id]?.isCorrect : undefined;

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
    if (missedTry) {
      playSound("miss", { silent: !soundsEnabled });
    }
  }, [missedTry, soundsEnabled]);

  return null;
}
