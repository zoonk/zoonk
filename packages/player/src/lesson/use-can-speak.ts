"use client";

import { useCanRecord } from "@zoonk/learn/speech/use-voice-recorder";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useLessonPlayerConfig } from "./lesson-player-context";
import { type PlayableLibraryStep } from "./lesson-player-types";

/**
 * A speaking screen is answered aloud. A learner who can't talk builds a line they were to say from
 * memory, and answers any other by its listening fallback. With neither, there is no way to answer
 * it: typing the sentence shown would only copy it.
 */
export function getSpokenAnswerMode({
  step,
  cantListen,
  canSpeak,
  cantTalk,
}: {
  step: Extract<PlayableLibraryStep, { kind: "spokenAnswer" }>;
  cantListen: boolean;
  canSpeak: boolean;
  cantTalk: boolean;
}): "build" | "listen" | "speak" | null {
  if (canSpeak && !cantTalk) {
    return "speak";
  }

  if (step.fromMemory && step.listening) {
    return "build";
  }

  const sentence = step.listening?.sentence;

  return sentence && (!sentence.readsItself || (!cantListen && sentence.audioUrl))
    ? "listen"
    : null;
}

/** Null until the page is in the browser, where whether it can record is known. */
export function useCanSpeak(): boolean | null {
  const { adapters, canRecordSpokenAnswer } = useLessonPlayerConfig();
  const isMounted = useIsMounted();
  const canRecord = useCanRecord();

  if (!isMounted) {
    return null;
  }

  return (Boolean(adapters.gradeSpokenAnswer) || Boolean(canRecordSpokenAnswer)) && canRecord;
}
