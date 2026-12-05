import { put } from "@vercel/blob";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { checkSentenceOrders } from "@zoonk/ai/tasks/language/check-sentence-orders";
import { generateLanguageSentenceOrders } from "@zoonk/ai/tasks/language/language-sentence-orders";
import { prisma } from "@zoonk/db";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { taskResult } from "../_test-utils/recorded-outputs";
import { getStartMock } from "../_test-utils/start-mock";
import { sentenceOrdersWorkflow } from "./sentence-orders-workflow";
import { type TileClip, voiceTileWorkflow } from "./voice-tile-workflow";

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
  const { lesson, sentence } = await languageLessonFixture();
  const owedAt = new Date(Date.now() - MS_PER_DAY);

  await prisma.lesson.update({
    data: { sentenceOrdersAttempts: attempts, updatedAt: owedAt },
    where: { id: lesson.id },
  });

  await prisma.lessonSentence.updateMany({
    data: { ordersOwedAt: owedAt },
    where: { lessonId: lesson.id },
  });

  return { lessonId: lesson.id, owedAt, sentenceId: sentence.id };
}

function readOrders({ lessonId, sentenceId }: { lessonId: string; sentenceId: string }) {
  return prisma.lessonSentence.findUniqueOrThrow({
    select: {
      lesson: { select: { sentenceOrdersAttempts: true, updatedAt: true } },
      ordersOwedAt: true,
      otherSentenceOrders: true,
      otherTranslationOrders: true,
    },
    where: { lessonId_sentenceId: { lessonId, sentenceId } },
  });
}

function mockVoice() {
  vi.mocked(put).mockImplementation(async (pathname) => ({
    contentDisposition: "inline",
    contentType: "application/octet-stream",
    downloadUrl: `https://blob.test/${pathname}`,
    etag: "",
    pathname,
    url: `https://blob.test/${pathname}`,
  }));

  vi.mocked(generateLanguageAudio).mockResolvedValue({
    data: {
      audio: new Uint8Array([1, 2, 3]),
      durationMs: 900,
      format: "mp3",
      provenance: {
        generatedAt: "2026-12-05T12:00:00.000Z",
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
  });
}

/** Each word's clip runs once under its token, as the workflow runtime runs it; a second start finds the first. */
function runTileClipsInline() {
  const holders = new Map<string, string>();
  const finished = new Set<string>();

  vi.mocked(getRun).mockImplementation(
    (runId: string) =>
      ({
        exists: Promise.resolve(true),
        status: Promise.resolve(finished.has(runId) ? "completed" : "running"),
      }) as never,
  );

  getStartMock().mockImplementation(async (_workflow, args, options) => {
    const token = options?.experimental_hook?.token ?? "";
    const holder = holders.get(token);

    if (holder) {
      throw new HookConflictError(token, holder);
    }

    const runId = `${token}:run`;
    holders.set(token, runId);
    await safeAsync(() => voiceTileWorkflow(args[0] as TileClip));
    finished.add(runId);

    return { runId } as never;
  });
}

function writeOrdersOf(lessonId: string) {
  return sentenceOrdersWorkflow({ lessonId, wait: "later" });
}

describe(sentenceOrdersWorkflow, () => {
  beforeEach(() => {
    mockVoice();
    runTileClipsInline();
  });

  it("saves the buildable candidates the review keeps, as the lesson's tiles, and marks the lesson changed", async () => {
    const owed = await owedLessonFixture();
    mockGenerated(RENT_CANDIDATES);
    mockReviewed(RENT_REVIEW);

    await expect(writeOrdersOf(owed.lessonId)).resolves.toBe("written");

    const stored = await readOrders(owed);

    expect(stored).toMatchObject({
      ordersOwedAt: null,
      otherSentenceOrders: [],
      otherTranslationOrders: ["o aluguel? é Quanto"],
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
      await prisma.lessonSentence.updateMany({
        data: { translation: "Qual é o valor do aluguel?" },
        where: { lessonId: owed.lessonId },
      });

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
      "the generator returns two results for one sentence",
      [...RENT_CANDIDATES, ...RENT_CANDIDATES],
      RENT_REVIEW,
    ],
    [
      "the review skips a candidate",
      RENT_CANDIDATES,
      [{ ...RENT_REVIEW[0]!, translationKeep: RENT_REVIEW[0]!.translationKeep?.slice(1) }],
    ],
    [
      "the review returns an extra verdict",
      RENT_CANDIDATES,
      [{ ...RENT_REVIEW[0]!, translationKeep: [true, false, true] }],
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

  async function owedJapaneseLesson(sentence = "昨日ご飯を食べませんでした") {
    const owed = await owedLessonFixture();

    await prisma.sentence.update({
      data: { sentence, targetLanguage: "ja" },
      where: { id: owed.sentenceId },
    });

    await prisma.lesson.update({ data: { targetLanguage: "ja" }, where: { id: owed.lessonId } });

    return owed;
  }

  function readTileWords() {
    return prisma.word.findMany({
      select: { audioUrl: true, word: true },
      where: { targetLanguage: "ja", word: { in: ["食べませんでした", "ご飯"] } },
    });
  }

  it("voices the tiles a lesson's sentence now splits into before publishing its new version", async () => {
    const owed = await owedJapaneseLesson();
    mockGenerated([{ otherOrders: [], otherTranslationOrders: [] }]);
    mockVoice();

    const versionsWhileVoicing: Date[] = [];
    const voice = vi.mocked(generateLanguageAudio).getMockImplementation();

    vi.mocked(generateLanguageAudio).mockImplementation(async (input) => {
      const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: owed.lessonId } });
      versionsWhileVoicing.push(lesson.updatedAt);
      return voice!(input);
    });

    await expect(writeOrdersOf(owed.lessonId)).resolves.toBe("written");

    const voiced = await readTileWords();
    const published = await prisma.lesson.findUniqueOrThrow({ where: { id: owed.lessonId } });

    expect(voiced).toHaveLength(2);
    expect(voiced.every((word) => word.audioUrl?.startsWith("https://blob.test/"))).toBe(true);
    expect(versionsWhileVoicing.length).toBeGreaterThan(0);

    expect(
      versionsWhileVoicing.every((version) => version.getTime() < published.updatedAt.getTime()),
    ).toBe(true);
  });

  it("voices a tile two lessons share once when their orders are written together", async () => {
    const sentence = "今朝パンを食べてきました";

    const [first, second] = await Promise.all([
      owedJapaneseLesson(sentence),
      owedJapaneseLesson(sentence),
    ]);

    mockGenerated([{ otherOrders: [], otherTranslationOrders: [] }]);

    await expect(
      Promise.all([writeOrdersOf(first.lessonId), writeOrdersOf(second.lessonId)]),
    ).resolves.toStrictEqual(["written", "written"]);

    const voicedTexts = vi.mocked(generateLanguageAudio).mock.calls.map(([input]) => input.text);

    expect(voicedTexts.filter((text) => text === "食べてきました")).toHaveLength(1);
  });

  it("writes the orders but keeps owing them while a tile's clip can't be voiced", async () => {
    const owed = await owedJapaneseLesson("明日は雨が降りません");
    mockGenerated([{ otherOrders: [], otherTranslationOrders: [] }]);

    vi.mocked(generateLanguageAudio).mockResolvedValue({
      data: null,
      error: new Error("voice unavailable"),
    });

    await expect(writeOrdersOf(owed.lessonId)).resolves.toBe("written");

    const stored = await readOrders(owed);

    expect(stored.ordersOwedAt).not.toBeNull();
    expect(stored.lesson.updatedAt.getTime()).toBeGreaterThan(owed.owedAt.getTime());
  });
});
