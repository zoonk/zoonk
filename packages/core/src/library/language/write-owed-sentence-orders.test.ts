import { checkSentenceOrders } from "@zoonk/ai/tasks/language/check-sentence-orders";
import { prisma } from "@zoonk/db";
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
  await prisma.lessonSentence.update({
    data: { ordersOwedAt: new Date() },
    where: { lessonId_sentenceId: { lessonId, sentenceId } },
  });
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
}: {
  lessonId: string;
  otherOrders: string[];
  otherTranslationOrders: string[];
  sentenceId: string;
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
          translation: PAY.sentenceTranslation,
          translationDistractors: ["renda", "custa"],
        },
      ],
      targetLanguage: "en",
    },
    lessonId,
  });
}

describe(writeCheckedSentenceOrders, () => {
  it("clears only the saved mistakes the new answers accept, such as one without the pronoun", async () => {
    const [right, wrong, { lesson, sentence, steps }] = await Promise.all([
      userFixture(),
      userFixture(),
      languageLessonFixture(PAY),
    ]);

    const stepId = steps.find((step) => step.kind === "listening")!.id;

    const miss = async (userId: string, arrangedWords: string[]) => {
      const run = await lessonRunFixture({ lessonId: lesson.id, userId });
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

      return prisma.mistake.findFirstOrThrow({ where: { stepId, userId } });
    };

    const accepted = await miss(right.id, ["pago", "o", "aluguel"]);
    const missed = await miss(wrong.id, ["pago", "o", "renda"]);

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
      prisma.mistake.findUniqueOrThrow({ where: { id: accepted.id } }),
    ).resolves.toMatchObject({ fixedAt: expect.any(Date), status: "fixed", stepId });

    await expect(
      prisma.mistake.findUniqueOrThrow({ where: { id: missed.id } }),
    ).resolves.toMatchObject({
      fixedAt: null,
      snapshot: { answer: "pago o renda" },
      status: "open",
      stepId,
    });
  });

  it("keeps a right answer an earlier run found when a new run misses it", async () => {
    const { lesson, sentence } = await languageLessonFixture(PAY);
    const where = { lessonId_sentenceId: { lessonId: lesson.id, sentenceId: sentence.id } };

    await prisma.lessonSentence.update({
      data: { otherTranslationOrders: ["o aluguel Eu pago"] },
      where,
    });

    await oweOrders({ lessonId: lesson.id, sentenceId: sentence.id });
    approveAll([], [true]);

    await candidatesFor({
      lessonId: lesson.id,
      otherOrders: [],
      otherTranslationOrders: ["Pago o aluguel"],
      sentenceId: sentence.id,
    });

    await expect(prisma.lessonSentence.findUniqueOrThrow({ where })).resolves.toMatchObject({
      otherTranslationOrders: ["pago o aluguel", "o aluguel Eu pago"],
    });
  });
});

describe(generateSentenceOrderCandidates, () => {
  it("does not schedule or spend attempts on an owed lesson without a target language", async () => {
    const { lesson, sentence } = await languageLessonFixture();

    await prisma.lessonSentence.update({
      data: { ordersOwedAt: new Date() },
      where: { lessonId_sentenceId: { lessonId: lesson.id, sentenceId: sentence.id } },
    });

    await prisma.lesson.update({ data: { targetLanguage: null }, where: { id: lesson.id } });

    await expect(generateSentenceOrderCandidates({ lessonId: lesson.id })).resolves.toStrictEqual({
      status: "skipped",
    });

    await expect(
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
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
      await prisma.lessonSentence.createMany({
        data: lessons.map((lesson) => ({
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
      });

      await expect(listOwedSentenceOrders()).resolves.toHaveLength(1000);
    } finally {
      await prisma.lesson.deleteMany({ where: { id: { in: lessonIds } } });
    }
  });
});
