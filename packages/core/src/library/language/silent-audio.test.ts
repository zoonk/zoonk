import { del } from "@vercel/blob";
import { prisma } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { sentenceFixture, wordFixture } from "@zoonk/testing/fixtures/words";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { describe, expect, it } from "vitest";
import {
  findSilentAudio,
  listSilentAudio,
  recordUnvoiceableAudio,
  saveSilentAudio,
} from "./silent-audio";

function candidate(url = "https://blob.test/clip.mp3") {
  return {
    durationMs: 900,
    provenance: {
      generatedAt: new Date().toISOString(),
      model: "openai/gpt-voice",
      promptVersion: "test",
      runId: "speech-run",
    },
    url,
  };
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

    expect(silent).toContainEqual({
      audioFailures: 0,
      id: tile.id,
      kind: "word",
      language: "fr",
      orgSlug: organization.slug,
      text: tile.word,
    });

    expect(silent).toContainEqual(expect.objectContaining({ id: sentence.id, kind: "sentence" }));
    expect(silent.map((item) => item.id)).not.toContain(ainu.id);
    expect(silent.map((item) => item.id)).not.toContain(recorded.id);
  });

  it("stops listing a word every voice failed, so the sweep stops paying for it", async () => {
    const organization = await organizationFixture();

    const word = await wordFixture({
      audioFailures: 3,
      organizationId: organization.id,
      targetLanguage: "fr",
    });

    const silent = await listSilentAudio();

    expect(silent.map((item) => item.id)).not.toContain(word.id);
    await expect(findSilentAudio({ id: word.id, kind: "word" })).resolves.toBeNull();
  });
});

describe(saveSilentAudio, () => {
  it("saves the recording for a silent sentence", async () => {
    const organization = await organizationFixture();

    const sentence = await sentenceFixture({
      organizationId: organization.id,
      targetLanguage: "es",
    });

    const row = await findSilentAudio({ id: sentence.id, kind: "sentence" });

    if (!row) {
      throw new Error("Expected a silent sentence");
    }

    await saveSilentAudio({ candidate: candidate(), row });

    const saved = await prisma.sentence.findUniqueOrThrow({ where: { id: sentence.id } });

    expect(saved.audioUrl).toBe("https://blob.test/clip.mp3");
    expect(saved.audioRunId).toBe("speech-run");
  });

  it("deletes a clip voiced for text the word no longer has, and keeps one a replay already saved", async () => {
    const organization = await organizationFixture();
    const word = await wordFixture({ organizationId: organization.id, targetLanguage: "fr" });
    const row = await findSilentAudio({ id: word.id, kind: "word" });

    if (!row) {
      throw new Error("Expected a silent word");
    }

    await saveSilentAudio({ candidate: candidate("https://blob.test/kept.mp3"), row });
    await saveSilentAudio({ candidate: candidate("https://blob.test/kept.mp3"), row });

    expect(del).not.toHaveBeenCalled();

    await prisma.word.update({
      data: { audioUrl: null, word: `${word.word}-new` },
      where: { id: word.id },
    });

    await saveSilentAudio({ candidate: candidate("https://blob.test/stale.mp3"), row });

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      audioUrl: null,
    });

    expect(del).toHaveBeenCalledExactlyOnceWith("https://blob.test/stale.mp3");
  });
});

describe(recordUnvoiceableAudio, () => {
  it("counts a run once, even when its write runs again", async () => {
    const organization = await organizationFixture();
    const word = await wordFixture({ organizationId: organization.id, targetLanguage: "fr" });
    const row = await findSilentAudio({ id: word.id, kind: "word" });

    if (!row) {
      throw new Error("Expected a silent word");
    }

    await recordUnvoiceableAudio(row);
    await recordUnvoiceableAudio(row);

    await expect(prisma.word.findUniqueOrThrow({ where: { id: word.id } })).resolves.toMatchObject({
      audioFailures: 1,
    });
  });
});
