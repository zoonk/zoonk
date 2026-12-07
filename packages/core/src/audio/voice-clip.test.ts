import { put } from "@vercel/blob";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { speechModels } from "@zoonk/ai/tasks/audio/speech-models";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { describe, expect, it, vi } from "vitest";
import { serveStoredFile, storeBlobUploads } from "../_test-utils/blob-uploads";
import { voicedClip } from "./_test-utils/clip-voice";
import { hearCandidateEnding, voiceClipCandidate } from "./voice-clip";

const FLASH = speechModels.geminiFlash;
const analytics = { traceId: "voicing-run" };
const library = { kind: "library" as const, orgSlug: "ai" };

function voiceInput(destination: Parameters<typeof voiceClipCandidate>[0]["destination"]) {
  return {
    analytics,
    destination,
    language: "it",
    lookAlike: null,
    model: FLASH,
    requestedModel: FLASH,
    text: "Ciao a tutti",
  };
}

describe(voiceClipCandidate, () => {
  it("stores a word's clip under its organization and a learner's clip in their private folder", async () => {
    storeBlobUploads();
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    vi.mocked(voiceClipWithModel).mockResolvedValue(voicedClip());

    await voiceClipCandidate(voiceInput(library));
    await voiceClipCandidate(voiceInput({ kind: "speechClip", ownerId: "learner-1" }));

    expect(vi.mocked(put).mock.calls.map(([pathname]) => pathname)).toStrictEqual([
      "audio/ai/ciao-a-tutti.mp3",
      expect.stringContaining("learner-1"),
    ]);

    expect(
      vi.mocked(voiceClipWithModel).mock.calls.map(([input]) => input.analytics),
    ).toStrictEqual([
      { contentScope: "shared", traceId: "voicing-run" },
      { contentScope: "personal", traceId: "voicing-run" },
    ]);
  });

  it("hands back a voice that failed as a value, uploading nothing", async () => {
    vi.mocked(voiceClipWithModel).mockResolvedValue({
      reason: `${FLASH} returned oversized audio`,
      status: "rejected",
    });

    await expect(voiceClipCandidate(voiceInput(library))).resolves.toStrictEqual({
      reason: `${FLASH} returned oversized audio`,
      status: "rejected",
    });

    expect(put).not.toHaveBeenCalled();
  });

  it("throws when the clip can't be stored, so its step retries", async () => {
    vi.mocked(voiceClipWithModel).mockResolvedValue(voicedClip());
    vi.mocked(put).mockRejectedValue(new Error("Blob unavailable"));

    await expect(voiceClipCandidate(voiceInput(library))).rejects.toThrow("Blob unavailable");
  });
});

describe(hearCandidateEnding, () => {
  const heard = {
    analytics,
    destination: library,
    language: "it",
    text: "vivo in",
    url: "https://blob.test/candidate.mp3",
  };

  it("keeps a clip the check can't answer for, unless it must be heard before it's shown", async () => {
    serveStoredFile({ data: new Uint8Array([1]), mediaType: "audio/mpeg" });
    vi.mocked(checkClipEnding).mockRejectedValue(new Error("Gemini unavailable"));

    await expect(hearCandidateEnding(heard)).resolves.toBe("unchecked");

    await expect(hearCandidateEnding({ ...heard, strict: true })).rejects.toThrow(
      "Gemini unavailable",
    );
  });

  it("retries when the stored clip can't be read, never passing a clip nobody heard", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 503 })),
    );

    await expect(hearCandidateEnding(heard)).rejects.toThrow("couldn't be read");
    expect(checkClipEnding).not.toHaveBeenCalled();
  });
});
