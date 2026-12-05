import { put } from "@vercel/blob";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { prisma } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { describe, expect, it, vi } from "vitest";
import { silentAudioWorkflow } from "./silent-audio-workflow";

describe(silentAudioWorkflow, () => {
  it("voices the words it can and leaves a word whose voice failed silent for the next try", async () => {
    const organization = await organizationFixture();

    const [failing, voiced] = await Promise.all([
      wordFixture({ organizationId: organization.id, targetLanguage: "fr", word: "mail" }),
      wordFixture({ organizationId: organization.id, targetLanguage: "fr" }),
    ]);

    vi.mocked(put).mockImplementation(async (pathname) => ({
      contentDisposition: "inline",
      contentType: "audio/mpeg",
      downloadUrl: `https://blob.test/${pathname}`,
      etag: "",
      pathname,
      url: `https://blob.test/${pathname}`,
    }));

    vi.mocked(generateLanguageAudio).mockImplementation(async ({ text }) =>
      text === "mail"
        ? { data: null, error: new Error("sounded English") }
        : {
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
          },
    );

    await expect(
      silentAudioWorkflow({
        items: [
          { id: failing.id, kind: "word" },
          { id: voiced.id, kind: "word" },
        ],
      }),
    ).resolves.toBe(1);

    const rows = await prisma.word.findMany({ where: { id: { in: [failing.id, voiced.id] } } });

    expect(rows.find((row) => row.id === failing.id)?.audioUrl).toBeNull();
    expect(rows.find((row) => row.id === voiced.id)?.audioUrl).not.toBeNull();
  });
});
