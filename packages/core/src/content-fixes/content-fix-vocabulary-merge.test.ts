import { type Filter, db, foundRow, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { userFixture } from "@zoonk/testing/fixtures/users";
import {
  sentenceFixture,
  wordFixture,
  wordPronunciationFixture,
} from "@zoonk/testing/fixtures/words";
import { describe, expect, it } from "vitest";
import { signInStaffWithPasskey } from "../_test-utils/staff-approval";
import { approve, proposeFix, signInProposer } from "./_test-utils/content-fix-steps";
import { proposeContentFix } from "./propose-content-fix";

const provenance = { model: "test", promptVersion: "test", runId: "test" };

async function twins() {
  const { id: organizationId } = await organizationFixture();
  const language = { organizationId, targetLanguage: "sr" };

  const [latin, cyrillic, other] = await Promise.all([
    wordFixture({ ...language, word: "LJUBAV" }),
    wordFixture({ ...language, word: "љубав" }),
    wordFixture({ ...language, word: "језик" }),
  ]);

  return { cyrillic, language, latin, other };
}

async function approveMerge(change: { id: string; mergeInto: string; model: "Word" | "Sentence" }) {
  await signInProposer();
  const fix = await proposeFix({ changes: [change], reason: "Consolidate a Serbian duplicate." });

  expect(fix.effects).toStrictEqual(
    expect.arrayContaining([
      expect.objectContaining({
        kind: "vocabularyMerged",
        links: 1,
        reviews: change.model === "Word" ? 2 : 1,
        steps: 1,
      }),
    ]),
  );

  const { key } = await signInStaffWithPasskey();

  await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
    fix: { status: "applied" },
  });
}

describe("merging Serbian vocabulary", () => {
  it("moves all word references and keeps the earliest learned date and strongest review", async () => {
    const [{ cyrillic, latin }, lesson, user] = await Promise.all([
      twins(),
      libraryLessonFixture({ targetLanguage: "sr" }),
      userFixture(),
    ]);

    const early = new Date("2026-03-01T00:00:00Z");
    const late = new Date("2026-03-02T00:00:00Z");
    const words = { language: "sr", userId: user.id } satisfies Filter<"learnerWords">;

    const [step, guide, strongReview] = await Promise.all([
      db
        .insert(tables.steps)
        .values({
          ...provenance,
          content: {},
          kind: "vocabulary",
          lessonId: lesson.id,
          position: 0,
          wordId: latin.id,
        })
        .returning()
        .then(foundRow),
      wordPronunciationFixture({ wordId: latin.id }),
      pronunciationReviewFixture({ ...words, dueAt: null, stage: 3, wordId: latin.id }),
      pronunciationReviewFixture({ ...words, stage: 1, wordId: cyrillic.id }),
      db
        .insert(tables.lessonWords)
        .values({
          ...provenance,
          lessonId: lesson.id,
          position: 0,
          translation: "love",
          wordId: latin.id,
        })
        .returning()
        .then(foundRow),
      db
        .insert(tables.wordMeaningReviews)
        .values({
          dueOn: late,
          lastReviewedAt: early,
          meaning: "love",
          stage: 2,
          userId: words.userId,
          userLanguage: "en",
          wordId: latin.id,
        })
        .returning()
        .then(foundRow),
      db.insert(tables.learnerWords).values([
        { ...words, learnedAt: early, text: latin.word, wordId: latin.id },
        { ...words, learnedAt: late, text: cyrillic.word, wordId: cyrillic.id },
      ]),
    ]);

    await approveMerge({ id: latin.id, mergeInto: cyrillic.id, model: "Word" });

    const [source, steps, guides, links, learned, reviews] = await Promise.all([
      db.query.words.findFirst({ where: { id: latin.id } }),
      db.query.steps.findFirst({ where: { id: step.id } }),
      db.query.wordPronunciations.findFirst({ where: { id: guide.id } }),
      db.query.lessonWords.findMany({ where: { lessonId: lesson.id } }),
      db.query.learnerWords.findMany({ where: words }),
      db.query.pronunciationReviews.findMany({ where: words }),
    ]);

    await expect(
      db.query.wordMeaningReviews.findMany({ where: { userId: words.userId } }),
    ).resolves.toMatchObject([{ meaning: "love", stage: 2, wordId: cyrillic.id }]);

    expect(source).toBeUndefined();
    expect(steps).toMatchObject({ wordId: cyrillic.id });
    expect(guides).toMatchObject({ wordId: cyrillic.id });
    expect(links).toMatchObject([{ translation: "love", wordId: cyrillic.id }]);
    expect(learned).toMatchObject([{ learnedAt: early, text: cyrillic.word, wordId: cyrillic.id }]);

    expect(reviews).toMatchObject([
      { dueAt: null, sentenceId: strongReview.sentenceId, stage: 3, wordId: cyrillic.id },
    ]);
  });

  it("moves a sentence's lesson, spoken screen and review to the twin", async () => {
    const [{ cyrillic, language }, lesson, user] = await Promise.all([
      twins(),
      libraryLessonFixture({ targetLanguage: "sr" }),
      userFixture(),
    ]);

    const [source, target] = await Promise.all([
      sentenceFixture({ ...language, sentence: "Ljubav je lepa." }),
      sentenceFixture({ ...language, sentence: "Љубав је лепа." }),
    ]);

    const [step, review] = await Promise.all([
      db
        .insert(tables.steps)
        .values({
          ...provenance,
          content: { targetText: source.sentence },
          kind: "spokenAnswer",
          lessonId: lesson.id,
          position: 0,
          sentenceId: source.id,
        })
        .returning()
        .then(foundRow),
      pronunciationReviewFixture({
        language: "sr",
        sentenceId: source.id,
        userId: user.id,
        wordId: cyrillic.id,
      }),
      db
        .insert(tables.lessonSentences)
        .values({
          ...provenance,
          explanation: "",
          lessonId: lesson.id,
          position: 0,
          sentenceId: source.id,
          translation: "Love is beautiful.",
        })
        .returning()
        .then(foundRow),
    ]);

    await approveMerge({ id: source.id, mergeInto: target.id, model: "Sentence" });

    const [old, savedStep, savedReview, links] = await Promise.all([
      db.query.sentences.findFirst({ where: { id: source.id } }),
      db.query.steps.findFirst({ where: { id: step.id } }),
      db.query.pronunciationReviews.findFirst({ where: { id: review.id } }),
      db.query.lessonSentences.findMany({ where: { lessonId: lesson.id } }),
    ]);

    expect(old).toBeUndefined();

    expect(savedStep).toMatchObject({
      content: { targetText: target.sentence },
      sentenceId: target.id,
    });

    expect(savedReview).toMatchObject({ sentenceId: target.id });
    expect(links).toMatchObject([{ ordersOwedAt: expect.any(Date), sentenceId: target.id }]);
  });

  it.each(["non-twin", "Cyrillic source"] as const)("refuses a %s", async (invalid) => {
    const { cyrillic, latin, other } = await twins();
    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [
          {
            id: invalid === "Cyrillic source" ? cyrillic.id : latin.id,
            mergeInto: invalid === "Cyrillic source" ? latin.id : other.id,
            model: "Word",
          },
        ],
        reason: "Try an invalid Serbian duplicate.",
      }),
    ).resolves.toMatchObject({ status: "invalid" });
  });
});
