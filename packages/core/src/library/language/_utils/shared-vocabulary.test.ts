import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { describe, expect, it } from "vitest";
import { languageLessonDraft } from "../_test-utils/language-lesson-draft";
import { saveBankWords, saveSharedVocabulary } from "./shared-vocabulary";

const provenance = {
  generatedAt: new Date(),
  model: "test",
  promptVersion: "test",
  runId: randomUUID(),
};

function serbianContent() {
  const draft = languageLessonDraft();
  const [word] = draft.words;
  const [sentence] = draft.sentences;

  return {
    ...draft,
    sentences: [
      { ...sentence!, romanization: "Kolko je", sentence: "Колико је кирија?" },
      { ...sentence!, romanization: null, sentence: "Koliko je depozit?" },
    ],
    words: [{ ...word!, distractors: ["депозит", "plata"], romanization: "kirja", word: "кирија" }],
  };
}

describe(saveSharedVocabulary, () => {
  it("never stores Serbian in Latin letters, and writes each row's romanization from its text", async () => {
    const organization = await organizationFixture();
    const targetLanguage = "sr";

    const shared = await saveSharedVocabulary({
      content: serbianContent(),
      learnerLanguage: "pt",
      organizationId: organization.id,
      provenance,
      targetLanguage,
    });

    expect([...shared.wordIdsByText.keys()].toSorted()).toStrictEqual(["депозит", "кирија"]);
    expect([...shared.sentenceIdsByText.keys()]).toStrictEqual(["Колико је кирија?"]);

    await expect(
      prisma.word.findMany({
        orderBy: { word: "asc" },
        select: { romanization: true, word: true },
        where: { organizationId: organization.id, targetLanguage },
      }),
    ).resolves.toStrictEqual([
      { romanization: "depozit", word: "депозит" },
      { romanization: "kirija", word: "кирија" },
    ]);

    await expect(
      prisma.sentence.findMany({
        select: { romanization: true },
        where: { organizationId: organization.id, targetLanguage },
      }),
    ).resolves.toStrictEqual([{ romanization: "Koliko je kirija?" }]);
  });
});

describe(saveBankWords, () => {
  it("skips a Latin Serbian tile and romanizes the Cyrillic ones", async () => {
    const organization = await organizationFixture();

    const ids = await saveBankWords({
      organizationId: organization.id,
      provenance,
      targetLanguage: "sr",
      texts: ["стан", "stan"],
    });

    expect([...ids.keys()]).toStrictEqual(["стан"]);

    await expect(
      prisma.word.findMany({
        select: { romanization: true, word: true },
        where: { organizationId: organization.id },
      }),
    ).resolves.toStrictEqual([{ romanization: "stan", word: "стан" }]);
  });
});
