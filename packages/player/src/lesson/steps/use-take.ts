"use client";

import {
  type MicrophoneProblem,
  type Recording,
  useVoiceRecorder,
} from "@zoonk/learn/speech/use-voice-recorder";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useLessonPlayer } from "../lesson-player-context";

export function useTake(stepId: string) {
  const { actions } = useLessonPlayer();
  const [micProblem, setMicProblem] = useState<MicrophoneProblem | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);

  const onRecorded = (next: Recording) => {
    setRecording(next);
    actions.submitSpokenAnswer({ ...next, attemptId: crypto.randomUUID(), stepId });
  };

  const recorder = useVoiceRecorder({ onRecorded });

  const startRecording = async () => {
    setMicProblem(null);
    actions.startRecording();

    const started = await recorder.start();

    if (started === "blocked" || started === "unavailable") {
      setMicProblem(started);
    }
  };

  return {
    isRecording: recorder.status === "acquiring" || recorder.status === "recording",
    micProblem,
    recorder,
    recording,
    startRecording,
  };
}

export type Take = ReturnType<typeof useTake>;

export function useMicrophoneLine(micProblem: MicrophoneProblem | null): string | null {
  const t = useExtracted();

  if (micProblem === "blocked") {
    return t({
      description:
        "The learner blocked the microphone for Zoonk in the browser. “Record” is the label of the button that starts the recording.",
      message: "Allow the microphone in your browser settings, then press Record.",
    });
  }

  return (
    micProblem &&
    t({
      description:
        "The microphone couldn't start (missing, or in use by something else). “Record” is the label of the button that starts the recording.",
      message: "We can’t use your microphone. Check it, then press Record.",
    })
  );
}
