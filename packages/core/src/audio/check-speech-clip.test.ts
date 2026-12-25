import { randomUUID } from "node:crypto";
import { del } from "@vercel/blob";
import { checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { serveStoredFile } from "../_test-utils/blob-uploads";
import { checkSpeechClipEnding, keepSpeechClip, replaceSpeechClip } from "./check-speech-clip";

const ADDED_BY = "google/gemini-3.8-flash-tts";
const clipAudio = new Uint8Array([7, 8, 9]);
const analytics = { distinctId: "learner", traceId: "check-run" };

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

    await expect(checkSpeechClipEnding({ analytics, assetId: clip.id })).resolves.toStrictEqual({
      status: "clean",
    });

    expect(checkClipEnding).toHaveBeenCalledExactlyOnceWith({
      analytics: { contentScope: "shared", ...analytics },
      audio: clipAudio,
      language: "it",
      mediaType: "audio/mpeg",
      serviceTier: undefined,
      text: "vivo in",
    });

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: clip.id } }).then(foundRow),
    ).resolves.toMatchObject({ checkOwedAt: null });
  });

  it("reports speech or a sound after the text as added, with what voicing it again needs", async () => {
    const clip = await storedClip();
    heard("sound");

    await expect(checkSpeechClipEnding({ analytics, assetId: clip.id })).resolves.toStrictEqual({
      clip: { language: "it", model: ADDED_BY, ownerId: null, text: "vivo in", url: clip.url },
      status: "added",
    });

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: clip.id } }).then(foundRow),
    ).resolves.toMatchObject({ checkOwedAt: clip.checkOwedAt });
  });

  it("skips a clip that's gone without a model call", async () => {
    await expect(
      checkSpeechClipEnding({ analytics, assetId: randomUUID() }),
    ).resolves.toStrictEqual({ status: "missing" });

    expect(checkClipEnding).not.toHaveBeenCalled();
  });

  it("throws when the check can't answer, so its step retries", async () => {
    const clip = await storedClip();
    vi.mocked(checkClipEnding).mockRejectedValue(new Error("Gemini unavailable"));

    await expect(checkSpeechClipEnding({ analytics, assetId: clip.id })).rejects.toThrow(
      "Gemini unavailable",
    );
  });
});

function candidate() {
  return {
    durationMs: 1200,
    provenance: {
      generatedAt: new Date().toISOString(),
      model: "microsoft/mai-voice-2.1-flash",
      promptVersion: "test-voice",
      runId: randomUUID(),
    },
    url: `https://blob.test/${randomUUID()}.mp3`,
  };
}

describe(replaceSpeechClip, () => {
  it("shows a new voicing in place of the clip it replaces", async () => {
    const clip = await storedClip();
    const replacement = candidate();

    await expect(
      replaceSpeechClip({ assetId: clip.id, candidate: replacement, replacing: clip.url }),
    ).resolves.toBe(true);

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: clip.id } }).then(foundRow),
    ).resolves.toMatchObject({
      checkOwedAt: null,
      durationMs: 1200,
      model: "microsoft/mai-voice-2.1-flash",
      reuseKey: clip.reuseKey,
      runId: replacement.provenance.runId,
      url: replacement.url,
    });
  });

  it("keeps a clip someone replaced after it was checked, deleting the new voicing", async () => {
    const clip = await storedClip();
    const fixed = `https://blob.test/${randomUUID()}.mp3`;
    const late = candidate();

    await db
      .update(tables.mediaAssets)
      .set({ url: fixed })
      .where(eq(tables.mediaAssets.id, clip.id));

    await expect(
      replaceSpeechClip({ assetId: clip.id, candidate: late, replacing: clip.url }),
    ).resolves.toBe(false);

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: clip.id } }).then(foundRow),
    ).resolves.toMatchObject({ model: ADDED_BY, url: fixed });

    expect(del).toHaveBeenCalledExactlyOnceWith(late.url);
  });

  it("keeps the new voicing when a replacement that went through runs again", async () => {
    const clip = await storedClip();
    const replacement = candidate();
    const input = { assetId: clip.id, candidate: replacement, replacing: clip.url };

    await expect(replaceSpeechClip(input)).resolves.toBe(true);
    await expect(replaceSpeechClip(input)).resolves.toBe(true);

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: clip.id } }).then(foundRow),
    ).resolves.toMatchObject({ url: replacement.url });

    expect(del).not.toHaveBeenCalled();
  });
});

describe(keepSpeechClip, () => {
  it("stops owing a check only for the clip it heard", async () => {
    const clip = await storedClip();
    const fixed = `https://blob.test/${randomUUID()}.mp3`;

    await keepSpeechClip({ assetId: clip.id, url: fixed });

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: clip.id } }).then(foundRow),
    ).resolves.toMatchObject({ checkOwedAt: clip.checkOwedAt });

    await keepSpeechClip({ assetId: clip.id, url: clip.url });

    await expect(
      db.query.mediaAssets.findFirst({ where: { id: clip.id } }).then(foundRow),
    ).resolves.toMatchObject({ checkOwedAt: null });
  });
});
