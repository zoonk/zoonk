"use client";

import { isSituationStep } from "@zoonk/core/lesson-player/lesson-run";
import { getChallengeChoiceVerdict } from "@zoonk/core/library/challenges/challenge-run";
import { playSound, preloadSounds } from "@zoonk/ui/lib/sounds";
import { useEffect, useRef } from "react";
import { getChallengeScreenIn } from "./_utils/challenge-progress";
import { isSolution } from "./_utils/lesson-steps";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";

/**
 * A case's Check plays the confirmed pick's verdict. Only a result the learner reached by Check
 * sounds, never one shown again by Back, a resume or a reload.
 */
function useCheckedPickSound(silent: boolean) {
  const { screen, state } = useLessonPlayer();
  const step = screen.step?.kind === "challenge" ? screen.step : null;
  const stepId = step?.id;
  const reached = step ? (state.revealed[step.id] ?? 0) : 0;
  const shown = step ? getChallengeScreenIn(state, step) : null;
  const pick = shown?.stage === "result" ? getChallengeChoiceVerdict(shown.step.choice) : null;
  const seen = useRef({ reached, stepId });

  useEffect(() => {
    const before = seen.current;
    seen.current = { reached, stepId };

    const isNew = before.stepId === stepId && reached === before.reached + 1;

    if (isNew && pick && !state.reviewing) {
      playSound(pick === "correct" ? "right" : "miss", { silent });
    }
  }, [pick, reached, silent, state.reviewing, stepId]);
}

export function LessonSounds() {
  const { soundsEnabled } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();
  const previousPhase = useRef(state.phase);
  const missedTry = state.missedTry !== null;
  const { step } = screen;
  const stepId = step?.id;
  const answer = stepId ? state.answers[stepId] : undefined;
  const revealed = isSolution(answer);
  const counts = step !== null && !isSituationStep(step) && !revealed;
  const isCorrect = stepId && counts ? state.results[stepId]?.isCorrect : undefined;
  const isCase = step?.kind === "challenge";

  useCheckedPickSound(!soundsEnabled);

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
    } else if (state.phase === "feedback" && isCorrect !== undefined && !isCase) {
      playSound(isCorrect ? "right" : "miss", { silent: !soundsEnabled });
    }
  }, [isCase, isCorrect, soundsEnabled, state.phase, state.reviewing]);

  useEffect(() => {
    if (missedTry) {
      playSound("miss", { silent: !soundsEnabled });
    }
  }, [missedTry, soundsEnabled]);

  return null;
}
