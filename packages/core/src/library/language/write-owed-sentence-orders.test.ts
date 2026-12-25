import { checkSentenceOrders } from "@zoonk/ai/tasks/language/check-sentence-orders";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonsFixture } from "@zoonk/testing/fixtures/library-lessons";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { lessonRunFixture } from "../../lesson-player/_test-utils/lesson-run-fixture";
import { checkLessonStep } from "../../lesson-player/check-lesson-step";
import {
  generateSentenceOrderCandidates,
  listOwedSentenceOrders,
  writeCheckedSentenceOrders,
} from "./write-owed-sentence-orders";

const PAY = { sentenceText: "I pay the rent", sentenceTranslation: "Eu pago o aluguel" };

async function oweOrders({ lessonId, sentenceId }: { lessonId: string; sentenceId: string }) {
  await db
    .update(tables.lessonSentences)
    .set({ ordersOwedAt: new Date() })
    .where(matching.lessonSentences({ lessonId, sentenceId }));
}

function approveAll(sentenceKeep: boolean[], translationKeep: boolean[]) {
  vi.mocked(checkSentenceOrders).mockResolvedValue({
    data: { sentences: [{ sentenceKeep, translationKeep }] },
    provenance: {} as never,
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

function candidatesFor({
  lessonId,
  otherOrders,
  otherTranslationOrders,
  sentenceId,
  translation = PAY.sentenceTranslation,
}: {
  lessonId: string;
  otherOrders: string[];
  otherTranslationOrders: string[];
  sentenceId: string;
  translation?: string;
}) {
  return writeCheckedSentenceOrders({
    candidates: {
      candidates: [{ otherOrders, otherTranslationOrders }],
      learnerLanguage: "pt",
      sentences: [
        {
          distractors: ["are", "many"],
          sentence: PAY.sentenceText,
          sentenceId,
          translation,
          translationDistractors: ["renda", "custa"],
        },
      ],
      targetLanguage: "en",
    },
    lessonId,
  });
}

async function missListening({
  arrangedWords,
  lessonId,
  stepId,
  userId,
}: {
  arrangedWords: string[];
  lessonId: string;
  stepId: string;
  userId: string;
}) {
  const run = await lessonRunFixture({ lessonId, userId });
  mockSession(userId);

  await checkLessonStep({
    input: {
      answer: { arrangedWords, kind: "listening" },
      durationMs: 8000,
      runId: run.id,
      timeZone: "UTC",
    },
    stepId,
  });

  return db.query.mistakes.findFirst({ where: { stepId, userId } }).then(foundRow);
}

describe(writeCheckedSentenceOrders, () => {
  it("clears only the saved mistakes the new answers accept, such as one without the pronoun", async () => {
    const [right, wrong, { lesson, sentence, steps }] = await Promise.all([
      userFixture(),
      userFixture(),
      languageLessonFixture(PAY),
    ]);

    const stepId = steps.find((step) => step.kind === "listening")!.id;

    const accepted = await missListening({
      arrangedWords: ["pago", "o", "aluguel"],
      lessonId: lesson.id,
      stepId,
      userId: right.id,
    });

    const missed = await missListening({
      arrangedWords: ["pago", "o", "renda"],
      lessonId: lesson.id,
      stepId,
      userId: wrong.id,
    });

    expect([accepted.status, missed.status]).toStrictEqual(["open", "open"]);

    await oweOrders({ lessonId: lesson.id, sentenceId: sentence.id });
    approveAll([], [true]);

    await candidatesFor({
      lessonId: lesson.id,
      otherOrders: [],
      otherTranslationOrders: ["Pago o aluguel"],
      sentenceId: sentence.id,
    });

    await expect(
      db.query.mistakes.findFirst({ where: { id: accepted.id } }).then(foundRow),
    ).resolves.toMatchObject({ fixedAt: expect.any(Date), status: "fixed", stepId });

    await expect(
      db.query.mistakes.findFirst({ where: { id: missed.id } }).then(foundRow),
    ).resolves.toMatchObject({
      fixedAt: null,
      snapshot: { answer: "pago o renda" },
      status: "open",
      stepId,
    });
  });

  it("clears a saved mistake whose answer the corrected translation accepts, and leaves the others' copies alone", async () => {
    const [right, wrong, { lesson, sentence, steps }] = await Promise.all([
      userFixture(),
      userFixture(),
      languageLessonFixture(PAY),
    ]);

    const stepId = steps.find((step) => step.kind === "listening")!.id;

    const accepted = await missListening({
      arrangedWords: ["pago", "o", "aluguel"],
      lessonId: lesson.id,
      stepId,
      userId: right.id,
    });

    const missed = await missListening({
      arrangedWords: ["pago", "o", "renda"],
      lessonId: lesson.id,
      stepId,
      userId: wrong.id,
    });

    await db
      .update(tables.lessonSentences)
      .set({ translation: "Pago o aluguel" })
      .where(matching.lessonSentences({ lessonId: lesson.id, sentenceId: sentence.id }));

    await oweOrders({ lessonId: lesson.id, sentenceId: sentence.id });

    await candidatesFor({
      lessonId: lesson.id,
      otherOrders: [],
      otherTranslationOrders: [],
      sentenceId: sentence.id,
      translation: "Pago o aluguel",
    });

    await expect(
      db.query.mistakes.findFirst({ where: { id: accepted.id } }).then(foundRow),
    ).resolves.toMatchObject({ fixedAt: expect.any(Date), status: "fixed" });

    await expect(
      db.query.mistakes.findFirst({ where: { id: missed.id } }).then(foundRow),
    ).resolves.toMatchObject({ snapshot: missed.snapshot, status: "open" });
  });

  it("keeps a right answer an earlier run found when a new run misses it", async () => {
    const { lesson, sentence } = await languageLessonFixture(PAY);

    const where = {
      lessonId: lesson.id,
      sentenceId: sentence.id,
    } satisfies Filter<"lessonSentences">;

    await db
      .update(tables.lessonSentences)
      .set({ otherTranslationOrders: ["o aluguel Eu pago"] })
      .where(matching.lessonSentences(where));

    await oweOrders({ lessonId: lesson.id, sentenceId: sentence.id });
    approveAll([], [true]);

    await candidatesFor({
      lessonId: lesson.id,
      otherOrders: [],
      otherTranslationOrders: ["Pago o aluguel"],
      sentenceId: sentence.id,
    });

    await expect(
      db.query.lessonSentences.findFirst({ where }).then(foundRow),
    ).resolves.toMatchObject({ otherTranslationOrders: ["Pago o aluguel", "o aluguel Eu pago"] });
  });
});

describe(generateSentenceOrderCandidates, () => {
  it("does not schedule or spend attempts on an owed lesson without a target language", async () => {
    const { lesson, sentence } = await languageLessonFixture();

    await db
      .update(tables.lessonSentences)
      .set({ ordersOwedAt: new Date() })
      .where(matching.lessonSentences({ lessonId: lesson.id, sentenceId: sentence.id }));

    await db
      .update(tables.lessons)
      .set({ targetLanguage: null })
      .where(eq(tables.lessons.id, lesson.id));

    await expect(generateSentenceOrderCandidates({ lessonId: lesson.id })).resolves.toStrictEqual({
      status: "skipped",
    });

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ sentenceOrdersAttempts: 0 });

    await expect(listOwedSentenceOrders()).resolves.not.toContain(lesson.id);
  });
});

describe(listOwedSentenceOrders, () => {
  it("starts at most 1,000 owed lessons so a backlog of thousands drains in days", async () => {
    const [{ sentence }, lessons] = await Promise.all([
      languageLessonFixture(),
      libraryLessonsFixture(1001, { language: "pt", targetLanguage: "en" }),
    ]);

    const lessonIds = lessons.map((lesson) => lesson.id);

    try {
      if (lessons.length > 0) {
        await db
          .insert(tables.lessonSentences)
          .values(
            lessons.map((lesson) => ({
              explanation: "Test sentence",
              lessonId: lesson.id,
              model: "test",
              ordersOwedAt: new Date("1900-01-01"),
              position: 0,
              promptVersion: "test",
              runId: "test",
              sentenceId: sentence.id,
              translation: "Quanto é o aluguel?",
            })),
          );
      }

      await expect(listOwedSentenceOrders()).resolves.toHaveLength(1000);
    } finally {
      await db.delete(tables.lessons).where(matching.lessons({ id: { in: [...lessonIds] } }));
    }
  });
});
