import {
  NO_SPEECH_CHECK_MODEL,
  transcribeSpeech,
} from "@zoonk/ai/tasks/language/transcribe-speech";
import { vi } from "vitest";

/** Transcriptions that grade a recording; the no-speech check's aren't counted. */
export function gradingTranscriptions() {
  return vi
    .mocked(transcribeSpeech)
    .mock.calls.filter(([params]) => params.model !== NO_SPEECH_CHECK_MODEL);
}

export function transcribed(text: string) {
  return {
    data: { text },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-transcribe",
      promptVersion: "test",
      provider: "openai",
      requestedModel: "openai/gpt-transcribe",
      runId: crypto.randomUUID(),
      usage: {},
    },
  };
}
