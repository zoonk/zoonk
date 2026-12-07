import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { vi } from "vitest";
import { storeBlobUploads } from "../../_test-utils/blob-uploads";
import { type ClipCandidate, planClip, voiceClipCandidate } from "../voice-clip";

export const SPEECH_PROVENANCE = {
  generatedAt: "2026-11-13T12:00:00.000Z",
  latencyMs: 1,
  model: "openai/gpt-voice",
  promptVersion: "test",
  provider: "openai",
  requestedModel: "openai/gpt-voice",
  runId: "speech-run",
  usage: {},
};

export function voicedClip(provenance: Partial<typeof SPEECH_PROVENANCE> = {}) {
  return {
    clip: {
      audio: new Uint8Array([1, 2, 3]),
      durationMs: 900,
      format: "mp3" as const,
      provenance: { ...SPEECH_PROVENANCE, ...provenance },
    },
    status: "voiced" as const,
  };
}

/** Every voicing a workflow asks for answers with a clip, uploaded to the test store. */
export function mockClipVoice() {
  storeBlobUploads();
  vi.mocked(voiceClipWithModel).mockResolvedValue(voicedClip());
}

/**
 * What the API's `voiceClip` does, one core bridge after another, without its checks: a clip from
 * the first model that voices it, or the last model's failure thrown.
 */
export async function voiceClipLikeWorkflow(
  clip: Omit<Parameters<typeof planClip>[0], "analytics">,
): Promise<ClipCandidate> {
  const analytics = { traceId: "test-run" };
  const plan = await planClip({ ...clip, analytics });
  const failures: string[] = [];

  for (const model of plan.models) {
    // oxlint-disable-next-line no-await-in-loop -- Like the workflow: the next model voices only after this one failed.
    const voicing = await voiceClipCandidate({
      ...clip,
      analytics,
      lookAlike: plan.lookAlike,
      model,
      requestedModel: plan.models[0] ?? model,
    });

    if (voicing.status === "voiced") {
      return voicing.candidate;
    }

    failures.push(voicing.reason);
  }

  throw new Error(failures.at(-1) ?? "No speech model");
}
