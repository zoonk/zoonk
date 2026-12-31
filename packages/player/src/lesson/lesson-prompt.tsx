"use client";

import { toBuildingStep, toListeningStep } from "@zoonk/core/lesson-player/grade-step-answer";
import { createContext, use, useState } from "react";
import { PlayerAudioProvider } from "../player-audio-context";
import { getPlayerStepAudioUrl } from "../player-step";
import { givenSpokenMode, isLanguageStep } from "./_utils/lesson-steps";
import { useLessonPlayer } from "./lesson-player-context";
import { type LessonPlayerState } from "./lesson-player-state";
import { type PlayableLibraryStep } from "./lesson-player-types";
import { getSpokenAnswerMode, useCanSpeak } from "./use-can-speak";
import { CANT_LISTEN_TODAY, CANT_TALK_TODAY, useTodayChoice } from "./use-today-choice";

function spokenMode({
  state,
  step,
  canSpeak,
  cantListen,
  cantTalk,
  comesBack,
}: {
  state: LessonPlayerState;
  step: PlayableLibraryStep;
  canSpeak: boolean;
  cantListen: boolean;
  cantTalk: boolean;
  /**
   * A line asked again isn't asked aloud while there's another way to ask it: one missed from
   * memory is built from tiles, since what went wrong may have been the sound, and any other was
   * missed by ear.
   */
  comesBack: boolean;
}) {
  if (step.kind !== "spokenAnswer") {
    return null;
  }

  if (state.results[step.id]?.heard) {
    return "speak";
  }

  const choices = { canSpeak, cantListen, step };

  return (
    givenSpokenMode({ answer: state.answers[step.id], step }) ??
    (comesBack ? getSpokenAnswerMode({ ...choices, cantTalk: true }) : null) ??
    getSpokenAnswerMode({ ...choices, cantTalk })
  );
}

/**
 * The line asked aloud, as the learner hears it: from memory it stays silent until it's shown, by
 * them or by the verdict.
 */
function getLineAudioUrl({
  state,
  step,
}: {
  state: LessonPlayerState;
  step: PlayableLibraryStep;
}): string | null {
  if (step.kind !== "spokenAnswer") {
    return null;
  }

  const covered = step.fromMemory && !state.results[step.id] && !state.helped.includes(step.id);

  return covered ? null : (step.listening?.sentence?.audioUrl ?? null);
}

/** The screen a speaking screen turns into for a learner who can't talk. */
function presentStep({
  mode,
  step,
}: {
  mode: ReturnType<typeof spokenMode>;
  step: PlayableLibraryStep;
}): PlayableLibraryStep {
  if (step.kind !== "spokenAnswer" || !step.listening) {
    return step;
  }

  const { fromMemory, listening } = step;

  if (mode === "build" && fromMemory) {
    return toBuildingStep({ listening, step, tiles: fromMemory.tiles });
  }

  return mode === "listen" ? toListeningStep({ listening, step }) : step;
}

type Prompt = {
  canSpeak: boolean;
  hearing: boolean;
  setCantTalk: (next: boolean) => void;
  mode: ReturnType<typeof spokenMode>;
  presented: PlayableLibraryStep;
};

const PromptContext = createContext<Prompt | null>(null);

export function LessonPrompt({
  children,
  step,
}: {
  children: React.ReactNode;
  step: PlayableLibraryStep;
}) {
  const { screen, state } = useLessonPlayer();
  const canSpeak = useCanSpeak() ?? true;
  const [cantTalk, chooseTalk] = useTodayChoice(CANT_TALK_TODAY);

  const [restored, setRestored] = useState(() => {
    const given = givenSpokenMode({ answer: state.answers[step.id], step });
    return given === "listen" || given === "build";
  });

  const setCantTalk = (next: boolean) => {
    setRestored(false);
    chooseTalk(next);
  };

  const [cantListen] = useTodayChoice(CANT_LISTEN_TODAY);

  const mode = spokenMode({
    canSpeak,
    cantListen,
    cantTalk: cantTalk || restored,
    comesBack: screen.secondTry,
    state,
    step,
  });

  const presented = presentStep({ mode, step });
  const hearing = !cantListen;

  const promptUrl =
    isLanguageStep(presented) && (presented.kind !== "listening" || hearing)
      ? getPlayerStepAudioUrl(presented.exercise)
      : null;

  const audioUrl = promptUrl ?? getLineAudioUrl({ state, step: presented });
  // A line to say is heard before it's said: once it's judged, only when the learner asks.
  const isSaid = presented.kind === "spokenAnswer" && Boolean(state.results[step.id]);

  return (
    <PromptContext value={{ canSpeak, hearing, mode, presented, setCantTalk }}>
      <PlayerAudioProvider
        audioUrl={audioUrl}
        // A text is read at the learner's own pace, and heard when they ask.
        autoplays={presented.kind !== "multipleChoice" && !isSaid}
      >
        {children}
      </PlayerAudioProvider>
    </PromptContext>
  );
}

export function usePresentedStep() {
  return use(PromptContext)?.presented;
}

export function useLessonPrompt() {
  const prompt = use(PromptContext);

  if (!prompt) {
    throw new Error("Missing lesson prompt");
  }

  return prompt;
}
