import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { prisma } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { sentenceFixture, wordFixture } from "@zoonk/testing/fixtures/words";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../../_test-utils/blob-uploads";
import { listSilentAudio, voiceSilentAudio } from "./silent-audio";

function voiced() {
  return {
    data: {
      audio: new Uint8Array([1]),
      durationMs: 900,
      format: "mp3",
      provenance: {
        generatedAt: new Date().toISOString(),
        latencyMs: 1,
        model: "openai/gpt-voice",
        promptVersion: "test",
        provider: "openai",
        requestedModel: "openai/gpt-voice",
        runId: "speech-run",
        usage: {},
      },
    },
    error: null,
  } as const;
}

describe(listSilentAudio, () => {
  it("lists every silent word and sentence a voice can speak, linked to a lesson or not", async () => {
    const organization = await organizationFixture();
    const organizationId = organization.id;

    expect(isTTSSupportedLanguage("ain")).toBe(false);

    const [tile, sentence, ainu, recorded] = await Promise.all([
      wordFixture({ organizationId, targetLanguage: "fr" }),
      sentenceFixture({ organizationId, targetLanguage: "es" }),
      wordFixture({ organizationId, targetLanguage: "ain" }),
      wordFixture({ audioUrl: "https://blob.test/a.mp3", organizationId, targetLanguage: "fr" }),
    ]);

    const silent = await listSilentAudio();

    expect(silent).toContainEqual({ id: tile.id, kind: "word" });
    expect(silent).toContainEqual({ id: sentence.id, kind: "sentence" });
    expect(silent.map((item) => item.id)).not.toContain(ainu.id);
    expect(silent.map((item) => item.id)).not.toContain(recorded.id);
  });
});

describe(voiceSilentAudio, () => {
  it("saves the recording for a silent sentence", async () => {
    const organization = await organizationFixture();

    const sentence = await sentenceFixture({
      organizationId: organization.id,
      targetLanguage: "es",
    });

    storeBlobUploads();
    vi.mocked(generateLanguageAudio).mockResolvedValue(voiced());

    await voiceSilentAudio({ id: sentence.id, kind: "sentence" });

    const saved = await prisma.sentence.findUniqueOrThrow({ where: { id: sentence.id } });

    expect(saved.audioUrl).toMatch(/^https:\/\/blob\.test\//u);
    expect(saved.audioRunId).toBe("speech-run");
  });

  it("throws when the voice fails, so the step tries again, and moves the silent word to the back", async () => {
    const organization = await organizationFixture();
    const organizationId = organization.id;
    const now = Date.now();

    const [word, waiting] = await Promise.all([
      wordFixture({ organizationId, targetLanguage: "fr", updatedAt: new Date(now - 120_000) }),
      wordFixture({ organizationId, targetLanguage: "fr", updatedAt: new Date(now - 60_000) }),
    ]);

    vi.mocked(generateLanguageAudio).mockResolvedValue({
      data: null,
      error: new Error("voice outage"),
    });

    await expect(voiceSilentAudio({ id: word.id, kind: "word" })).rejects.toThrow("voice outage");

    const after = await prisma.word.findUniqueOrThrow({ where: { id: word.id } });

    expect(after.audioUrl).toBeNull();
    expect(after.updatedAt.getTime()).toBeGreaterThan(waiting.updatedAt.getTime());
  });

  it("leaves a word without the clip voiced for text it no longer has", async () => {
    const organization = await organizationFixture();
    const word = await wordFixture({ organizationId: organization.id, targetLanguage: "en" });
    storeBlobUploads();

    vi.mocked(generateLanguageAudio).mockImplementation(async () => {
      await prisma.word.update({ data: { word: "rental" }, where: { id: word.id } });
      return voiced();
    });

    await voiceSilentAudio({ id: word.id, kind: "word" });

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      audioUrl: null,
      word: "rental",
    });
  });
});
