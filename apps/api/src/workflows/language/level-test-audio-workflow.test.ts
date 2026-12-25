import { put } from "@vercel/blob";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { getSpeechClipKey } from "@zoonk/core/audio/speech-clip-key";
import * as levelTestAudio from "@zoonk/core/language/level-test/prepare-level-test-audio";
import { db, foundRow, tables } from "@zoonk/db";
import { levelTestQuestions } from "@zoonk/testing/fixtures/level-tests";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { serveStoredFiles } from "../_test-utils/stored-files";
import { levelTestAudioWorkflow } from "./level-test-audio-workflow";

const voiced = {
  clip: {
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
  status: "voiced" as const,
};

/** A Mandarin bank stored before its passages could be voiced, as the migration leaves one. */
async function bankOwingAudio(levels: string[] = ["B1"]) {
  const pair = { language: `x${crypto.randomUUID().slice(0, 8)}`, targetLanguage: "zh" };
  const passage = `${crypto.randomUUID()}我们星期六下午两点在公园见面。`;

  const questions = levelTestQuestions(levels).map((question) => ({
    ...question,
    passage: `${passage} ${question.level}`,
  }));

  await db
    .insert(tables.languageLevelTests)
    .values({
      ...pair,
      audioOwedAt: new Date(),
      content: { questions, speaking: [] },
      model: "test",
      promptVersion: "test",
      runId: crypto.randomUUID(),
    });

  return { pair, passage };
}

function findBank(pair: { language: string; targetLanguage: string }) {
  return db.query.languageLevelTests.findFirst({ where: { ...pair } }).then(foundRow);
}

describe(levelTestAudioWorkflow, () => {
  beforeEach(() => {
    serveStoredFiles();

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
    vi.mocked(voiceClipWithModel).mockResolvedValue(voiced);

    await levelTestAudioWorkflow({ pair });

    await expect(
      db.query.mediaAssets.findFirst({
        where: { reuseKey: getSpeechClipKey({ language: "zh", text: `${passage} B1` }) },
      }),
    ).resolves.toMatchObject({ kind: "audio", ownerId: null });

    await expect(findBank(pair)).resolves.toMatchObject({ audioFailures: 0, audioOwedAt: null });

    vi.mocked(voiceClipWithModel).mockClear();
    await levelTestAudioWorkflow({ pair });

    expect(voiceClipWithModel).not.toHaveBeenCalled();
  });

  it("counts a run that leaves a passage silent, so the sweep tries again", async () => {
    const { pair } = await bankOwingAudio();

    vi.mocked(voiceClipWithModel).mockResolvedValue({
      reason: "Refused",
      status: "rejected" as const,
    });

    await levelTestAudioWorkflow({ pair });

    await expect(findBank(pair)).resolves.toMatchObject({
      audioFailures: 1,
      audioOwedAt: expect.any(Date),
    });
  });

  it("leaves the bank owing without counting a run that no voice could be reached for", async () => {
    const { pair } = await bankOwingAudio();

    vi.mocked(voiceClipWithModel).mockResolvedValue({
      reason: "Gateway down",
      status: "unavailable" as const,
    });

    await levelTestAudioWorkflow({ pair });

    await expect(findBank(pair)).resolves.toMatchObject({
      audioFailures: 0,
      audioOwedAt: expect.any(Date),
    });
  });

  it("keeps the clips that were voiced when another fails, and voices only the missing one next time", async () => {
    const { pair, passage } = await bankOwingAudio(["A1", "A2"]);
    const failing = `${passage} A2`;

    vi.mocked(voiceClipWithModel).mockImplementation(async ({ text }) =>
      text === failing ? { reason: "Voice unavailable", status: "rejected" as const } : voiced,
    );

    await levelTestAudioWorkflow({ pair });

    const clips = await db.query.mediaAssets.findMany({
      columns: { prompt: true },
      where: { prompt: { like: `${passage}%` } },
    });

    expect(clips.map((clip) => clip.prompt)).toStrictEqual([`${passage} A1`]);

    vi.mocked(voiceClipWithModel).mockClear();
    await levelTestAudioWorkflow({ pair });

    expect(
      new Set(vi.mocked(voiceClipWithModel).mock.calls.map(([input]) => input.text)),
    ).toStrictEqual(new Set([failing]));
  });

  it("stops the test waiting when the run fails, and keeps the bank owing", async () => {
    const { pair } = await bankOwingAudio();

    vi.spyOn(levelTestAudio, "listLevelTestPassagesToVoice").mockRejectedValueOnce(
      new Error("Database unavailable"),
    );

    await expect(levelTestAudioWorkflow({ pair })).rejects.toThrow("Database unavailable");

    const bank = await findBank(pair);

    expect(bank).toMatchObject({ audioFailures: 0, audioOwedAt: expect.any(Date) });
    expect(bank.content).not.toHaveProperty("voicing");
  });
});
