import { checkSentenceOrders } from "@zoonk/ai/tasks/language/check-sentence-orders";
import { generateLanguageSentenceOrders } from "@zoonk/ai/tasks/language/language-sentence-orders";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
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
  vi.mocked(checkSentenceOrders).mockResolvedValue(
    taskResult({ sentences: [{ sentenceKeep, translationKeep }] }),
  );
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
          replies: [],
          saved: { otherOrders: [], otherTranslationOrders: [] },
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
});

describe(generateSentenceOrderCandidates, () => {
  it("reviews a lesson's saved answers again with the replies that ask for them, dropping one the cue rules out", async () => {
    const { lesson, sentence } = await languageLessonFixture({
      sentenceText: "Thank you, sir",
      sentenceTranslation: "Eu agradeço ao senhor",
    });

    const where = {
      lessonId: lesson.id,
      sentenceId: sentence.id,
    } satisfies Filter<"lessonSentences">;

    await libraryStepFixture({
      content: {
        cue: "Agradeça com formalidade.",
        partner: "Gerente",
        thread: [{ speaker: "them", text: "Here is your key." }],
      },
      kind: "reply",
      lessonId: lesson.id,
      position: 90,
      sentenceId: sentence.id,
    });

    await db
      .update(tables.lessonSentences)
      .set({ otherSentenceOrders: ["Thank you"], otherTranslationOrders: ["Agradeço ao senhor"] })
      .where(matching.lessonSentences(where));

    await oweOrders(where);

    vi.mocked(generateLanguageSentenceOrders).mockResolvedValue(
      taskResult({ sentences: [{ otherOrders: [], otherTranslationOrders: [] }] }),
    );

    approveAll([false], [true]);

    const generated = await generateSentenceOrderCandidates({ lessonId: lesson.id });

    if (generated.status !== "generated") {
      throw new Error("Expected candidates to review");
    }

    await expect(
      writeCheckedSentenceOrders({ candidates: generated.candidates, lessonId: lesson.id }),
    ).resolves.toBe("written");

    expect(vi.mocked(checkSentenceOrders).mock.lastCall?.[0].sentences).toMatchObject([
      {
        replies: [
          {
            conversation: [{ speaker: "partner", text: "Here is your key." }],
            cue: "Agradeça com formalidade.",
            partner: "Gerente",
          },
        ],
        sentenceCandidates: ["Thank you"],
        translationCandidates: ["Agradeço ao senhor"],
      },
    ]);

    await expect(
      db.query.lessonSentences.findFirst({ where }).then(foundRow),
    ).resolves.toMatchObject({
      ordersOwedAt: null,
      otherSentenceOrders: [],
      otherTranslationOrders: ["Agradeço ao senhor"],
    });
  });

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
