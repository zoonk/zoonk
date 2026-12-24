import { put } from "@vercel/blob";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { checkSentenceOrders } from "@zoonk/ai/tasks/language/check-sentence-orders";
import { generateLanguageSentenceOrders } from "@zoonk/ai/tasks/language/language-sentence-orders";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { taskResult } from "../_test-utils/recorded-outputs";
import { STORED, serveStoredFiles } from "../_test-utils/stored-files";
import { sentenceOrdersWorkflow } from "./sentence-orders-workflow";

const MAX_ATTEMPTS = 8;

type Generated = Awaited<ReturnType<typeof generateLanguageSentenceOrders>>["data"]["sentences"];
type Reviewed = Awaited<ReturnType<typeof checkSentenceOrders>>["data"]["sentences"];

function mockGenerated(sentences: Generated) {
  vi.mocked(generateLanguageSentenceOrders).mockResolvedValue(taskResult({ sentences }));
}

function mockReviewed(sentences: Reviewed) {
  vi.mocked(checkSentenceOrders).mockResolvedValue(taskResult({ sentences }));
}

const RENT_CANDIDATES: Generated = [
  {
    otherOrders: ["The rent is how much?", "How much is the deposit?"],
    otherTranslationOrders: ["O aluguel é quanto?", "É quanto o aluguel?"],
  },
];

const RENT_REVIEW: Reviewed = [{ sentenceKeep: [false], translationKeep: [true, false] }];

async function owedLessonFixture({ attempts = 0 }: { attempts?: number } = {}) {
  const [{ lesson, sentence }] = await Promise.all([
    languageLessonFixture(),
    aiOrganizationFixture(),
  ]);

  const owedAt = new Date(Date.now() - MS_PER_DAY);

  await db
    .update(tables.lessons)
    .set({ sentenceOrdersAttempts: attempts, updatedAt: owedAt })
    .where(eq(tables.lessons.id, lesson.id));

  await db
    .update(tables.lessonSentences)
    .set({ ordersOwedAt: owedAt })
    .where(eq(tables.lessonSentences.lessonId, lesson.id));

  return { lessonId: lesson.id, owedAt, sentenceId: sentence.id };
}

function readOrders({ lessonId, sentenceId }: { lessonId: string; sentenceId: string }) {
  return db.query.lessonSentences
    .findFirst({
      columns: { ordersOwedAt: true, otherSentenceOrders: true, otherTranslationOrders: true },
      where: { lessonId, sentenceId },
      with: { lesson: { columns: { sentenceOrdersAttempts: true, updatedAt: true } } },
    })
    .then(foundRow);
}

function writeOrdersOf(lessonId: string) {
  return sentenceOrdersWorkflow({ lessonId, wait: "later" });
}

async function owedJapaneseLesson(sentence = "昨日ご飯を食べませんでした") {
  const owed = await owedLessonFixture();

  await db
    .update(tables.sentences)
    .set({ sentence, targetLanguage: "ja" })
    .where(eq(tables.sentences.id, owed.sentenceId));

  await db
    .update(tables.lessons)
    .set({ targetLanguage: "ja" })
    .where(eq(tables.lessons.id, owed.lessonId));

  return owed;
}

function mockStoredClips() {
  serveStoredFiles();

  vi.mocked(put).mockImplementation(async (pathname) => ({
    contentDisposition: "inline",
    contentType: "audio/mpeg",
    downloadUrl: `${STORED}${pathname}`,
    etag: "",
    pathname,
    url: `${STORED}${pathname}`,
  }));
}

function voicedClip() {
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

function readTileWords(words = ["食べませんでした", "ご飯"]) {
  return db.query.words.findMany({
    columns: { audioUrl: true, updatedAt: true, word: true },
    where: { targetLanguage: "ja", word: { in: [...words] } },
  });
}

describe(sentenceOrdersWorkflow, () => {
  it("saves the buildable candidates the review keeps, as the review wrote them, and marks the lesson changed", async () => {
    const owed = await owedLessonFixture();
    mockGenerated(RENT_CANDIDATES);
    mockReviewed(RENT_REVIEW);

    await expect(writeOrdersOf(owed.lessonId)).resolves.toBe("written");

    const stored = await readOrders(owed);

    expect(stored).toMatchObject({
      ordersOwedAt: null,
      otherSentenceOrders: [],
      otherTranslationOrders: ["O aluguel é quanto?"],
    });

    expect(stored.lesson.updatedAt.getTime()).toBeGreaterThan(owed.owedAt.getTime());

    expect(generateLanguageSentenceOrders).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        learnerLanguage: "pt",
        sentences: [expect.objectContaining({ sentence: "How much is the rent?" })],
        serviceTier: "flex",
        targetLanguage: "en",
      }),
    );

    expect(checkSentenceOrders).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        sentences: [
          {
            sentence: "How much is the rent?",
            sentenceCandidates: ["The rent is how much?"],
            translation: "Quanto é o aluguel?",
            translationCandidates: ["O aluguel é quanto?", "É quanto o aluguel?"],
          },
        ],
      }),
    );

    await expect(writeOrdersOf(owed.lessonId)).resolves.toBe("skipped");
  });

  it("saves no orders without a review when nothing generated can be built from the tiles", async () => {
    const owed = await owedLessonFixture();
    mockGenerated([{ otherOrders: ["How much is the deposit?"], otherTranslationOrders: [] }]);

    await expect(writeOrdersOf(owed.lessonId)).resolves.toBe("written");

    await expect(readOrders(owed)).resolves.toMatchObject({
      ordersOwedAt: null,
      otherSentenceOrders: [],
      otherTranslationOrders: [],
    });

    expect(checkSentenceOrders).not.toHaveBeenCalled();
  });

  it("leaves a lesson whose sentences changed during the review owing orders for its new sentences", async () => {
    const owed = await owedLessonFixture();
    mockGenerated(RENT_CANDIDATES);

    vi.mocked(checkSentenceOrders).mockImplementation(async () => {
      await db
        .update(tables.lessonSentences)
        .set({ translation: "Qual é o valor do aluguel?" })
        .where(eq(tables.lessonSentences.lessonId, owed.lessonId));

      return taskResult({ sentences: RENT_REVIEW });
    });

    await expect(writeOrdersOf(owed.lessonId)).resolves.toBe("changed");

    await expect(readOrders(owed)).resolves.toMatchObject({
      lesson: { updatedAt: owed.owedAt },
      ordersOwedAt: owed.owedAt,
      otherSentenceOrders: [],
      otherTranslationOrders: [],
    });
  });

  it.each([
    ["the generator returns no result for the sentence", [], RENT_REVIEW],
    [
      "the review skips a candidate",
      RENT_CANDIDATES,
      [{ ...RENT_REVIEW[0]!, translationKeep: RENT_REVIEW[0]!.translationKeep?.slice(1) }],
    ],
  ])("keeps the lesson owing its orders when %s", async (_case, generated, reviewed) => {
    const owed = await owedLessonFixture();
    mockGenerated(generated);
    mockReviewed(reviewed);

    await expect(writeOrdersOf(owed.lessonId)).rejects.toThrow();

    await expect(readOrders(owed)).resolves.toMatchObject({
      lesson: { updatedAt: owed.owedAt },
      ordersOwedAt: owed.owedAt,
      otherSentenceOrders: [],
      otherTranslationOrders: [],
    });
  });

  it("counts every try that reached a model and stops paying once the tries run out", async () => {
    const owed = await owedLessonFixture({ attempts: MAX_ATTEMPTS - 3 });
    mockGenerated(RENT_CANDIDATES);
    vi.mocked(checkSentenceOrders).mockRejectedValue(new Error("Gateway unavailable"));

    await expect(writeOrdersOf(owed.lessonId)).rejects.toThrow("Gateway unavailable");

    mockReviewed(RENT_REVIEW);

    await expect(writeOrdersOf(owed.lessonId)).resolves.toBe("skipped");

    expect(generateLanguageSentenceOrders).toHaveBeenCalledTimes(2);
    expect(checkSentenceOrders).toHaveBeenCalledOnce();

    await expect(readOrders(owed)).resolves.toMatchObject({
      lesson: { sentenceOrdersAttempts: MAX_ATTEMPTS },
      ordersOwedAt: owed.owedAt,
    });
  });

  it("saves and voices a word for each tile its sentence now splits into before the orders refresh the lesson", async () => {
    const owed = await owedJapaneseLesson();
    mockGenerated([{ otherOrders: [], otherTranslationOrders: [] }]);
    mockStoredClips();
    vi.mocked(voiceClipWithModel).mockResolvedValue(voicedClip());

    await expect(writeOrdersOf(owed.lessonId)).resolves.toBe("written");

    const tiles = await readTileWords();

    expect(tiles).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ audioUrl: expect.stringContaining(STORED), word: "ご飯" }),
        expect.objectContaining({
          audioUrl: expect.stringContaining(STORED),
          word: "食べませんでした",
        }),
      ]),
    );

    const { updatedAt } = foundRow(
      await db.query.lessons.findFirst({
        columns: { updatedAt: true },
        where: { id: owed.lessonId },
      }),
    );

    const lastVoiced = Math.max(...tiles.map((tile) => tile.updatedAt.getTime()));

    expect(updatedAt.getTime()).toBeGreaterThanOrEqual(lastVoiced);
  });

  it("leaves a tile no voice could be reached for silent and still writes the orders", async () => {
    const owed = await owedJapaneseLesson("今日パンを食べました");
    mockGenerated([{ otherOrders: [], otherTranslationOrders: [] }]);

    vi.mocked(voiceClipWithModel).mockResolvedValue({
      reason: "Gateway down",
      status: "unavailable",
    });

    await expect(writeOrdersOf(owed.lessonId)).resolves.toBe("written");

    await expect(readTileWords(["パン", "食べました"])).resolves.toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ audioUrl: null, word: "パン" }),
        expect.objectContaining({ audioUrl: null, word: "食べました" }),
      ]),
    );
  });
});
