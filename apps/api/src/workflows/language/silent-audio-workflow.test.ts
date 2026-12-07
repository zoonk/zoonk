import { put } from "@vercel/blob";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { listSilentAudio } from "@zoonk/core/library/language/silent-audio";
import { prisma } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { describe, expect, it, vi } from "vitest";
import { sleep } from "workflow";
import { getRun } from "workflow/api";
import { mockHookConflict } from "../../../mocks/workflow";
import { silentAudioWorkflow } from "./silent-audio-workflow";

function voiced() {
  return {
    clip: {
      audio: new Uint8Array([1]),
      durationMs: 900,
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
}

describe(silentAudioWorkflow, () => {
  it("voices the words it can and counts a run against a word no voice could make a clip for", async () => {
    const organization = await organizationFixture();

    const [failing, voicedWord] = await Promise.all([
      wordFixture({ organizationId: organization.id, targetLanguage: "fr", word: "zzz." }),
      wordFixture({ organizationId: organization.id, targetLanguage: "fr", word: "Bonjour." }),
    ]);

    vi.mocked(put).mockImplementation(async (pathname) => ({
      contentDisposition: "inline",
      contentType: "audio/mpeg",
      downloadUrl: `https://blob.test/${pathname}`,
      etag: "",
      pathname,
      url: `https://blob.test/${pathname}`,
    }));

    vi.mocked(voiceClipWithModel).mockImplementation(async ({ model, text }) =>
      text === "zzz." ? { reason: `${model} returned silent audio`, status: "rejected" } : voiced(),
    );

    const ids = new Set([failing.id, voicedWord.id]);
    const silent = await listSilentAudio();
    const items = silent.filter((row) => ids.has(row.id));

    await expect(silentAudioWorkflow({ items })).resolves.toBe(1);

    const rows = await prisma.word.findMany({ where: { id: { in: [...ids] } } });

    expect(rows.find((row) => row.id === failing.id)).toMatchObject({
      audioFailures: 1,
      audioUrl: null,
    });

    expect(rows.find((row) => row.id === voicedWord.id)).toMatchObject({
      audioFailures: 0,
      audioUrl: expect.stringContaining("blob.test/audio/"),
    });
  });

  it("leaves a word for the next run, counting nothing, when no voice could be reached", async () => {
    const organization = await organizationFixture();
    const word = await wordFixture({ organizationId: organization.id, targetLanguage: "fr" });

    vi.mocked(voiceClipWithModel).mockResolvedValue({
      reason: "Gateway down",
      status: "unavailable",
    });

    const silent = await listSilentAudio();
    const items = silent.filter((row) => row.id === word.id);

    await expect(silentAudioWorkflow({ items })).resolves.toBe(0);

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      audioFailures: 0,
      audioUrl: null,
    });
  });

  it("pays once for a word another run is voicing: it waits its turn and finds the word voiced", async () => {
    const organization = await organizationFixture();
    const word = await wordFixture({ organizationId: organization.id, targetLanguage: "fr" });
    const silent = await listSilentAudio();
    const item = silent.find((row) => row.id === word.id);

    mockHookConflict(
      { returnValue: Promise.resolve(null), runId: "other-run" },
      { tokens: /^voice-silent-audio:/u },
    );

    vi.mocked(getRun).mockReturnValue({
      cancel: vi.fn(),
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as unknown as ReturnType<typeof getRun>);

    // The other run saves its clip while this one waits, then lets go of the word.
    vi.mocked(sleep).mockImplementationOnce(async () => {
      await prisma.word.update({
        data: { audioUrl: "https://blob.test/audio/other-run.mp3" },
        where: { id: word.id },
      });

      mockHookConflict(null);
    });

    await expect(silentAudioWorkflow({ items: item ? [item] : [] })).resolves.toBe(0);

    expect(voiceClipWithModel).not.toHaveBeenCalled();

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      audioUrl: "https://blob.test/audio/other-run.mp3",
    });
  });
});
