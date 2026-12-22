"use client";

import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { requestSpeechClip } from "../../lib/speech/speech-clip-request";

export function LearnerSpeechProvider({ children }: { children: React.ReactNode }) {
  return <SpeechPlayerProvider voice={requestSpeechClip}>{children}</SpeechPlayerProvider>;
}
