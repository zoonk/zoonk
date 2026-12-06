import { randomUUID } from "node:crypto";
import { del } from "@vercel/blob";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { prisma } from "@zoonk/db";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { assert, beforeEach, describe, expect, it, vi } from "vitest";
import { serveStoredFile, storeBlobUploads } from "../_test-utils/blob-uploads";
import {
  type SpeechClipCandidate,
  checkSpeechClipEnding,
  replaceSpeechClip,
  voiceSpeechClipAgain,
} from "./check-speech-clip";

const ADDED_BY = "google/gemini-3.8-flash-tts";
const clipAudio = new Uint8Array([7, 8, 9]);

function heard(added: "none" | "sound" | "speech") {
  vi.mocked(checkClipEnding).mockResolvedValue({
    data: { added, heard: "vivo in casa" },
    provenance: {} as never,
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

function storedClip() {
  return mediaAssetFixture({
    checkOwedAt: new Date(),
    durationMs: 1800,
    kind: "audio",
    language: "it",
    model: ADDED_BY,
    prompt: "vivo in",
    reuseKey: `audio:it:${randomUUID()}`,
    url: `https://blob.test/${randomUUID()}.mp3`,
  });
}

describe(checkSpeechClipEnding, () => {
  beforeEach(() => {
    serveStoredFile({ data: clipAudio, mediaType: "audio/mpeg" });
  });

  it("hears the stored clip against its text, at the standard tier, and it owes no check after passing", async () => {
    const clip = await storedClip();
    heard("none");

    await expect(
      checkSpeechClipEnding({ analytics: { distinctId: "learner" }, assetId: clip.id }),
    ).resolves.toBe("clean");

    expect(checkClipEnding).toHaveBeenCalledExactlyOnceWith({
      analytics: { contentScope: "shared", distinctId: "learner" },
      audio: clipAudio,
      language: "it",
      mediaType: "audio/mpeg",
      serviceTier: undefined,
      text: "vivo in",
    });

    await expect(
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: clip.id } }),
    ).resolves.toMatchObject({ checkOwedAt: null });
  });

  it("reports speech or a sound after the text as added, still owing its check", async () => {
    const clip = await storedClip();
    heard("sound");

    await expect(checkSpeechClipEnding({ assetId: clip.id })).resolves.toBe("added");

    await expect(
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: clip.id } }),
    ).resolves.toMatchObject({ checkOwedAt: clip.checkOwedAt });
  });

  it("hears a new voicing without settling the stored clip's check", async () => {
    const clip = await storedClip();
    const read = serveStoredFile({ data: clipAudio, mediaType: "audio/mpeg" });
    heard("none");

    await expect(
      checkSpeechClipEnding({ assetId: clip.id, candidate: candidateFor(clip.url) }),
    ).resolves.toBe("clean");

    expect(read).toHaveBeenCalledExactlyOnceWith("https://blob.test/candidate.mp3");

    await expect(
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: clip.id } }),
    ).resolves.toMatchObject({ checkOwedAt: clip.checkOwedAt });
  });

  it("skips a clip that's gone without a model call", async () => {
    await expect(checkSpeechClipEnding({ assetId: randomUUID() })).resolves.toBe("missing");
    expect(checkClipEnding).not.toHaveBeenCalled();
  });

  it("throws when the check can't answer, so its step retries", async () => {
    const clip = await storedClip();
    vi.mocked(checkClipEnding).mockRejectedValue(new Error("Gemini unavailable"));

    await expect(checkSpeechClipEnding({ assetId: clip.id })).rejects.toThrow("Gemini unavailable");
  });
});

function candidateFor(replacing: string): SpeechClipCandidate {
  return {
    durationMs: 1200,
    provenance: {
      generatedAt: new Date(),
      model: "google/gemini-3.8-flash-lite-tts",
      promptVersion: "test-voice",
      runId: randomUUID(),
    },
    replacing,
    url: "https://blob.test/candidate.mp3",
  };
}

describe(voiceSpeechClipAgain, () => {
  beforeEach(() => {
    storeBlobUploads();
  });

  it("voices the clip again without the models that added to it, and shows it once replaced", async () => {
    const clip = await storedClip();
    const runId = randomUUID();

    vi.mocked(generateLanguageAudio).mockResolvedValue({
      data: {
        audio: new Uint8Array([4, 5, 6]),
        durationMs: 1200,
        format: "mp3",
        provenance: {
          generatedAt: new Date().toISOString(),
          latencyMs: 700,
          model: "microsoft/mai-voice-2.1-flash",
          promptVersion: "test-voice",
          provider: "microsoft",
          requestedModel: "microsoft/mai-voice-2.1-flash",
          runId,
          usage: { audioSeconds: 1.2 },
        },
      },
      error: null,
    });

    const candidate = await voiceSpeechClipAgain({
      assetId: clip.id,
      skipModels: ["google/gemini-3.8-flash-lite-tts"],
    });

    expect(generateLanguageAudio).toHaveBeenCalledExactlyOnceWith({
      analytics: { contentScope: "shared" },
      checkEnding: false,
      language: "it",
      skipModels: [ADDED_BY, "google/gemini-3.8-flash-lite-tts"],
      text: "vivo in",
    });

    assert(candidate);

    expect(candidate).toMatchObject({ durationMs: 1200, replacing: clip.url });

    await replaceSpeechClip({ assetId: clip.id, candidate });

    await expect(
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: clip.id } }),
    ).resolves.toMatchObject({
      checkOwedAt: null,
      durationMs: 1200,
      model: "microsoft/mai-voice-2.1-flash",
      reuseKey: clip.reuseKey,
      runId,
      url: candidate.url,
    });

    expect(del).not.toHaveBeenCalled();
  });

  it("throws when no model could voice it, so its step retries", async () => {
    const clip = await storedClip();

    vi.mocked(generateLanguageAudio).mockResolvedValue({
      data: null,
      error: new Error("All TTS providers failed"),
    });

    await expect(voiceSpeechClipAgain({ assetId: clip.id, skipModels: [] })).rejects.toThrow(
      "All TTS providers failed",
    );
  });

  it("keeps a clip someone replaced after it was checked, deleting the new voicing", async () => {
    const clip = await storedClip();
    const fixed = `https://blob.test/${randomUUID()}.mp3`;

    await prisma.mediaAsset.update({ data: { url: fixed }, where: { id: clip.id } });
    await replaceSpeechClip({ assetId: clip.id, candidate: candidateFor(clip.url) });

    await expect(
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: clip.id } }),
    ).resolves.toMatchObject({ model: ADDED_BY, url: fixed });

    expect(del).toHaveBeenCalledExactlyOnceWith("https://blob.test/candidate.mp3");
  });
});
