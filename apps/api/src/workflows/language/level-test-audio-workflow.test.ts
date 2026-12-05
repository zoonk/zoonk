import { put } from "@vercel/blob";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { getSpeechClipKey } from "@zoonk/core/audio/speech-clip-key";
import { prisma } from "@zoonk/db";
import { levelTestQuestions } from "@zoonk/testing/fixtures/level-tests";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { levelTestAudioWorkflow } from "./level-test-audio-workflow";

const voiced = {
  data: {
    audio: new Uint8Array([1]),
    durationMs: 40_000,
    format: "mp3" as const,
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "google/gemini-3.8-flash-tts",
      promptVersion: "test",
      provider: "google",
      requestedModel: "google/gemini-3.8-flash-tts",
      runId: "speech-run",
      usage: {},
    },
  },
  error: null,
};

/** A Mandarin bank stored before its passages could be voiced, as the migration leaves one. */
async function bankOwingAudio() {
  const pair = { language: `x${crypto.randomUUID().slice(0, 8)}`, targetLanguage: "zh" };
  const passage = `${crypto.randomUUID()}我们星期六下午两点在公园见面。`;

  const questions = levelTestQuestions(["B1"]).map((question) => ({ ...question, passage }));

  await prisma.languageLevelTest.create({
    data: {
      ...pair,
      audioOwedAt: new Date(),
      content: { questions, speaking: [] },
      model: "test",
      promptVersion: "test",
      runId: crypto.randomUUID(),
    },
  });

  return { pair, passage };
}

function findBank(pair: { language: string; targetLanguage: string }) {
  return prisma.languageLevelTest.findUniqueOrThrow({ where: { languagePair: pair } });
}

describe(levelTestAudioWorkflow, () => {
  beforeEach(() => {
    vi.mocked(put).mockImplementation(async (pathname) => ({
      contentDisposition: "inline",
      contentType: "audio/mpeg",
      downloadUrl: `https://blob.test/${pathname}`,
      etag: "",
      pathname,
      url: `https://blob.test/${pathname}`,
    }));
  });

  it("voices the silent passages of a bank that owes audio and clears what it owes", async () => {
    const { pair, passage } = await bankOwingAudio();
    vi.mocked(generateLanguageAudio).mockResolvedValue(voiced);

    await levelTestAudioWorkflow({ pair });

    await expect(
      prisma.mediaAsset.findUnique({
        where: { reuseKey: getSpeechClipKey({ language: "zh", text: passage }) },
      }),
    ).resolves.toMatchObject({ kind: "audio", ownerId: null });

    await expect(findBank(pair)).resolves.toMatchObject({ audioFailures: 0, audioOwedAt: null });

    vi.mocked(generateLanguageAudio).mockClear();
    await levelTestAudioWorkflow({ pair });

    expect(generateLanguageAudio).not.toHaveBeenCalled();
  });

  it("counts a run that leaves a passage silent, so the sweep tries again", async () => {
    const { pair } = await bankOwingAudio();
    vi.mocked(generateLanguageAudio).mockResolvedValue({ data: null, error: new Error("Refused") });

    await levelTestAudioWorkflow({ pair });

    await expect(findBank(pair)).resolves.toMatchObject({
      audioFailures: 1,
      audioOwedAt: expect.any(Date),
    });
  });
});
