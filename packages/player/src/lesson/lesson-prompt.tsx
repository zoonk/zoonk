"use client";

import { toListeningStep } from "@zoonk/core/lesson-player/grade-step-answer";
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
}: {
  state: LessonPlayerState;
  step: PlayableLibraryStep;
  canSpeak: boolean;
  cantListen: boolean;
  cantTalk: boolean;
}) {
  if (step.kind !== "spokenAnswer") {
    return null;
  }

  if (state.results[step.id]?.heard) {
    return "speak";
  }

  return (
    givenSpokenMode({ answer: state.answers[step.id], step }) ??
    getSpokenAnswerMode({ canSpeak, cantListen, cantTalk, step })
  );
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
  const { state } = useLessonPlayer();
  const canSpeak = useCanSpeak() ?? true;
  const [cantTalk, chooseTalk] = useTodayChoice(CANT_TALK_TODAY);
  const [restored, setRestored] = useState(() => state.answers[step.id]?.kind === "listening");

  const setCantTalk = (next: boolean) => {
    setRestored(false);
    chooseTalk(next);
  };

  const [cantListen] = useTodayChoice(CANT_LISTEN_TODAY);
  const mode = spokenMode({ canSpeak, cantListen, cantTalk: cantTalk || restored, state, step });

  const presented =
    mode === "listen" && step.kind === "spokenAnswer" && step.listening
      ? toListeningStep({ listening: step.listening, step })
      : step;

  const hearing = !cantListen;

  const audioUrl =
    isLanguageStep(presented) && (presented.kind !== "listening" || hearing)
      ? getPlayerStepAudioUrl(presented.exercise)
      : null;

  return (
    <PromptContext value={{ canSpeak, hearing, mode, presented, setCantTalk }}>
      <PlayerAudioProvider audioUrl={audioUrl}>{children}</PlayerAudioProvider>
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
