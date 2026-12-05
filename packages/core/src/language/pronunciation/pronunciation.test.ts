import { assessPronunciation } from "@zoonk/ai/tasks/language/assess-pronunciation";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { GUEST_OUT_OF_HELP } from "../../_test-utils/guest-out-of-help";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { judgeHears } from "../../_test-utils/pronunciation-judge";
import { getUsageRule } from "../../entitlements/limits";
import { getLanguageTodayView } from "../../view-models/language/get-language-today-view";
import { answerPronunciationReview } from "./answer-pronunciation-review";
import { finishPronunciationRound } from "./finish-pronunciation-round";
import { getPronunciationReviews } from "./get-pronunciation-reviews";
import { schedulePronunciationReviews } from "./schedule-pronunciation-reviews";

const AUDIO = { bytes: ONE_SECOND_RECORDING, mediaType: "audio/webm;codecs=opus" };
const TIME_ZONE = "America/Sao_Paulo";

/** Queues what the transcriber writes, then what the no-speech check hears. */
function mockTranscripts(...texts: string[]) {
  for (const text of texts) {
    vi.mocked(transcribeSpeech).mockResolvedValueOnce({ data: { text } } as Awaited<
      ReturnType<typeof transcribeSpeech>
    >);
  }
}

function mockHeard({ heard, word }: { heard: string; word: string }) {
  const isCorrect = heard === word;
  mockTranscripts(heard, heard);

  judgeHears({
    transcript: heard,
    words: [
      {
        heard: isCorrect ? null : heard,
        issue: isCorrect ? null : "sound",
        status: isCorrect ? "correct" : "different",
        text: word,
      },
    ],
  });
}

async function learnerWithWord(text = `rent${crypto.randomUUID().slice(0, 8)}`) {
  const [{ goal, user }, organization] = await Promise.all([
    languageGoalFixture(),
    aiOrganizationFixture(),
  ]);

  const word = await wordFixture({
    audioUrl: `https://audio.test/${text}.mp3`,
    organizationId: organization.id,
    targetLanguage: "en",
    word: text,
  });

  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
  mockSession(user.id);

  return { goal, user, word };
}

describe(schedulePronunciationReviews, () => {
  it("brings mispronounced words back tomorrow, restarting a word already under review", async () => {
    const { user, word } = await learnerWithWord();
    const newWord = `deposit${crypto.randomUUID().slice(0, 8)}`;

    await pronunciationReviewFixture({ stage: 2, userId: user.id, wordId: word.id });

    vi.useFakeTimers({ now: new Date("2026-09-28T00:30:00.000Z"), toFake: ["Date"] });

    const ids = await schedulePronunciationReviews({
      targetLanguage: "en",
      timeZone: TIME_ZONE,
      userId: user.id,
      userLanguage: "pt",
      words: [`${word.word.toUpperCase()}?`, `${newWord},`],
    });

    vi.useRealTimers();

    const reviews = await prisma.pronunciationReview.findMany({
      include: { word: true },
      where: { id: { in: ids } },
    });

    expect(reviews.map((review) => [review.word.word, review.stage, review.dueAt])).toStrictEqual(
      expect.arrayContaining([
        [word.word, 0, new Date("2026-09-28T03:00:00.000Z")],
        [newWord, 0, new Date("2026-09-28T03:00:00.000Z")],
      ]),
    );

    expect(reviews).toHaveLength(2);
  });

  it("reviews the voiced word whose case differs by the target language's rules", async () => {
    const [{ user }, organization] = await Promise.all([
      languageGoalFixture(),
      aiOrganizationFixture(),
    ]);

    const key = crypto.randomUUID();

    const voiced = await wordFixture({
      audioUrl: "https://audio.test/iyi.mp3",
      organizationId: organization.id,
      targetLanguage: "tr",
      word: `İyi-${key}`,
    });

    const ids = await schedulePronunciationReviews({
      targetLanguage: "tr",
      timeZone: TIME_ZONE,
      userId: user.id,
      userLanguage: "pt",
      words: [`iyi-${key}`],
    });

    const reviews = await prisma.pronunciationReview.findMany({ where: { id: { in: ids } } });
    expect(reviews.map((review) => review.wordId)).toStrictEqual([voiced.id]);
  });
});

describe("pronunciation review writes", () => {
  it("changes nothing when a word already coming back tomorrow is missed again today", async () => {
    const { user, word } = await learnerWithWord();

    const schedule = () =>
      schedulePronunciationReviews({
        targetLanguage: "en",
        timeZone: TIME_ZONE,
        userId: user.id,
        userLanguage: "pt",
        words: [word.word],
      });

    vi.useFakeTimers({ now: new Date("2026-09-28T12:00:00.000Z"), toFake: ["Date"] });

    try {
      const [first] = await schedule();

      await expect(schedule()).resolves.toStrictEqual([first]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe(getPronunciationReviews, () => {
  it("lists the goal language's due words with the respelling and tip for the learner", async () => {
    const { goal, user, word } = await learnerWithWord();
    const other = await userFixture();

    await prisma.wordPronunciation.create({
      data: { pronunciation: "RÉNT", tip: "O r é suave.", userLanguage: "pt", wordId: word.id },
    });

    const [later, learned, spanish] = await Promise.all([
      wordFixture({ organizationId: word.organizationId, targetLanguage: "en" }),
      wordFixture({ organizationId: word.organizationId, targetLanguage: "en" }),
      wordFixture({ organizationId: word.organizationId, targetLanguage: "es" }),
    ]);

    const [due] = await Promise.all([
      pronunciationReviewFixture({ userId: user.id, wordId: word.id }),
      pronunciationReviewFixture({
        dueAt: new Date(Date.now() + MS_PER_DAY),
        userId: user.id,
        wordId: later.id,
      }),
      pronunciationReviewFixture({ dueAt: null, stage: 3, userId: user.id, wordId: learned.id }),
      pronunciationReviewFixture({ language: "es", userId: user.id, wordId: spanish.id }),
      pronunciationReviewFixture({ userId: other.id, wordId: word.id }),
    ]);

    const result = await getPronunciationReviews({ goalId: goal.id });

    expect(result).toStrictEqual({
      reviews: {
        goalId: goal.id,
        language: "en",
        nextDay: null,
        words: [
          {
            audioUrl: word.audioUrl,
            id: due.id,
            respelling: "RÉNT",
            romanization: null,
            tip: "O r é suave.",
            word: word.word,
          },
        ],
      },
      status: "ready",
    });
  });

  it("names the learner's next day words come back, and how many fall on it, when none is due", async () => {
    vi.useFakeTimers({ now: new Date("2026-03-10T12:00:00.000Z"), toFake: ["Date"] });

    try {
      const { goal, user, word } = await learnerWithWord();
      await prisma.goal.update({ data: { timezone: "America/Sao_Paulo" }, where: { id: goal.id } });

      const [evening, nextDay] = await Promise.all([
        wordFixture({ organizationId: word.organizationId, targetLanguage: "en" }),
        wordFixture({ organizationId: word.organizationId, targetLanguage: "en" }),
      ]);

      await Promise.all([
        pronunciationReviewFixture({
          dueAt: new Date("2026-03-11T13:00:00.000Z"),
          userId: user.id,
          wordId: word.id,
        }),
        pronunciationReviewFixture({
          dueAt: new Date("2026-03-12T02:00:00.000Z"),
          userId: user.id,
          wordId: evening.id,
        }),
        pronunciationReviewFixture({
          dueAt: new Date("2026-03-12T04:00:00.000Z"),
          userId: user.id,
          wordId: nextDay.id,
        }),
      ]);

      await expect(getPronunciationReviews({ goalId: goal.id })).resolves.toStrictEqual({
        reviews: {
          goalId: goal.id,
          language: "en",
          nextDay: { count: 2, day: "2026-03-11" },
          words: [],
        },
        status: "ready",
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows nothing for a goal that isn't a language", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "learn", userId: user.id });
    mockSession(user.id);

    await expect(getPronunciationReviews({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notLanguage",
    });
  });
});

describe(answerPronunciationReview, () => {
  it("asks a guest who used today's help to sign up before calling any model", async () => {
    const { goal, user, word } = await learnerWithWord();
    const review = await pronunciationReviewFixture({ userId: user.id, wordId: word.id });

    await usageRecordsFixture({
      count: getUsageRule({ kind: "assist", tier: "guest" }).day ?? 0,
      createdAt: new Date(),
      kind: "assist",
      userId: user.id,
    });

    mockGuestSession(user.id);

    await expect(
      answerPronunciationReview({
        audio: AUDIO,
        fields: {
          durationMs: 1200,
          goalId: goal.id,
          roundId: crypto.randomUUID(),
          timeZone: TIME_ZONE,
        },
        reviewId: review.id,
      }),
    ).resolves.toStrictEqual(GUEST_OUT_OF_HELP);

    expect(assessPronunciation).not.toHaveBeenCalled();
  });

  it("climbs a rung when the word is said right and records it as time spoken", async () => {
    const { goal, user, word } = await learnerWithWord();
    const review = await pronunciationReviewFixture({ userId: user.id, wordId: word.id });
    const roundId = crypto.randomUUID();

    mockHeard({ heard: word.word, word: word.word });

    const result = await answerPronunciationReview({
      audio: AUDIO,
      fields: { durationMs: 1200, goalId: goal.id, roundId, timeZone: TIME_ZONE },
      reviewId: review.id,
    });

    expect(result).toMatchObject({ grade: { isCorrect: true }, status: "graded" });

    const [updated, attempt] = await Promise.all([
      prisma.pronunciationReview.findUniqueOrThrow({ where: { id: review.id } }),
      prisma.attempt.findFirstOrThrow({ where: { userId: user.id } }),
    ]);

    expect(updated.stage).toBe(1);
    expect(updated.dueAt?.getTime()).toBeGreaterThan(Date.now() + MS_PER_DAY);

    expect(attempt).toMatchObject({
      answer: { kind: "spoken", pronunciationReviewId: review.id, roundId, transcript: word.word },
      durationMs: 1200,
      evidence: null,
      isCorrect: true,
      targetLanguage: "en",
    });
  });

  it("starts the word over when it still sounds different", async () => {
    const { goal, user, word } = await learnerWithWord();
    const review = await pronunciationReviewFixture({ stage: 2, userId: user.id, wordId: word.id });

    mockHeard({ heard: "hent", word: word.word });

    const result = await answerPronunciationReview({
      audio: AUDIO,
      fields: {
        durationMs: 900,
        goalId: goal.id,
        roundId: crypto.randomUUID(),
        timeZone: TIME_ZONE,
      },
      reviewId: review.id,
    });

    expect(result).toMatchObject({ grade: { isCorrect: false, transcript: "hent" } });

    await expect(
      prisma.pronunciationReview.findUniqueOrThrow({ where: { id: review.id } }),
    ).resolves.toMatchObject({ stage: 0 });

    await expect(prisma.mistake.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("passes a matching transcript when the audio model fails, but never fails on spelling alone", async () => {
    const { goal, user, word } = await learnerWithWord();
    const review = await pronunciationReviewFixture({ userId: user.id, wordId: word.id });

    const answer = (text: string) => {
      const outage = new Error("provider down");
      vi.mocked(assessPronunciation).mockRejectedValueOnce(outage).mockRejectedValueOnce(outage);
      mockTranscripts(text, text);

      return answerPronunciationReview({
        audio: AUDIO,
        fields: {
          durationMs: 900,
          goalId: goal.id,
          roundId: crypto.randomUUID(),
          timeZone: TIME_ZONE,
        },
        reviewId: review.id,
      });
    };

    await expect(answer("hent")).rejects.toThrow("provider down");
    await expect(answer(word.word)).resolves.toMatchObject({ grade: { isCorrect: true } });

    expect(transcribeSpeech).toHaveBeenCalledWith(expect.objectContaining({ language: "en" }));
    expect(vi.mocked(transcribeSpeech).mock.calls[0]?.[0]?.model).toBeUndefined();
  });

  it("hides another learner's review and rejects audio it can't grade", async () => {
    const { goal, word } = await learnerWithWord();
    const owner = await userFixture();
    const review = await pronunciationReviewFixture({ userId: owner.id, wordId: word.id });

    const fields = {
      durationMs: 900,
      goalId: goal.id,
      roundId: crypto.randomUUID(),
      timeZone: TIME_ZONE,
    };

    await expect(
      answerPronunciationReview({ audio: AUDIO, fields, reviewId: review.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      answerPronunciationReview({
        audio: { bytes: new Uint8Array(), mediaType: "audio/webm" },
        fields,
        reviewId: review.id,
      }),
    ).resolves.toStrictEqual({ status: "invalidAudio" });

    expect(assessPronunciation).not.toHaveBeenCalled();
  });
});

describe(finishPronunciationRound, () => {
  it("counts a round once toward today's totals, Brain Power and the ledger", async () => {
    const { goal, user, word } = await learnerWithWord();
    const second = await wordFixture({ organizationId: word.organizationId, targetLanguage: "en" });

    const [first, next] = await Promise.all([
      pronunciationReviewFixture({ userId: user.id, wordId: word.id }),
      pronunciationReviewFixture({ userId: user.id, wordId: second.id }),
    ]);

    const roundId = crypto.randomUUID();
    const fields = { durationMs: 1500, goalId: goal.id, roundId, timeZone: TIME_ZONE };

    mockHeard({ heard: word.word, word: word.word });
    await answerPronunciationReview({ audio: AUDIO, fields, reviewId: first.id });

    mockHeard({ heard: "wrong", word: second.word });
    await answerPronunciationReview({ audio: AUDIO, fields, reviewId: next.id });

    const input = { goalId: goal.id, timeZone: TIME_ZONE };

    const [finished, again] = await Promise.all([
      finishPronunciationRound({ input, roundId }),
      finishPronunciationRound({ input, roundId }),
    ]);

    expect(finished).toStrictEqual(again);
    expect(finished).toMatchObject({ result: { correct: 1, total: 2 }, status: "ready" });

    const events = await prisma.learningEvent.findMany({ where: { userId: user.id } });

    expect(events).toHaveLength(1);

    expect(events[0]).toMatchObject({
      contentIds: { pronunciationRoundId: roundId },
      correctAnswers: 1,
      goalId: goal.id,
      incorrectAnswers: 1,
      kind: "review",
      lessonKind: "pronunciationReview",
    });

    const progress = await prisma.userProgress.findUniqueOrThrow({ where: { userId: user.id } });

    expect(Number(progress.totalBrainPower)).toBe(
      finished.status === "ready" ? finished.result.brainPower : -1,
    );
  });

  it("celebrates the belt and the tenth of Energy a round reaches", async () => {
    const { goal, user, word } = await learnerWithWord();
    const review = await pronunciationReviewFixture({ userId: user.id, wordId: word.id });
    const roundId = crypto.randomUUID();

    await prisma.userProgress.upsert({
      create: {
        currentEnergy: 79.95,
        lastActiveAt: new Date(),
        totalBrainPower: 2499n,
        userId: user.id,
      },
      update: { currentEnergy: 79.95, lastActiveAt: new Date(), totalBrainPower: 2499n },
      where: { userId: user.id },
    });

    mockHeard({ heard: word.word, word: word.word });

    await answerPronunciationReview({
      audio: AUDIO,
      fields: { durationMs: 1500, goalId: goal.id, roundId, timeZone: TIME_ZONE },
      reviewId: review.id,
    });

    await expect(
      finishPronunciationRound({ input: { goalId: goal.id, timeZone: TIME_ZONE }, roundId }),
    ).resolves.toMatchObject({
      result: {
        ceremony: { key: "yellow", kind: "belt" },
        reached: { energy: 80, level: { color: "yellow", level: 1 } },
      },
    });
  });

  it("refuses a round with no answers and another learner's goal", async () => {
    const { goal } = await learnerWithWord();
    const other = await userFixture();
    const otherGoal = await goalFixture({ kind: "language", userId: other.id });
    const input = { goalId: goal.id, timeZone: TIME_ZONE };

    await expect(
      finishPronunciationRound({ input, roundId: crypto.randomUUID() }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(
      finishPronunciationRound({
        input: { ...input, goalId: otherGoal.id },
        roundId: crypto.randomUUID(),
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe("the pronunciation row on a language goal's Today", () => {
  it("names the first due words and counts them all", async () => {
    const { goal, user, word } = await learnerWithWord();

    const words = await Promise.all(
      Array.from({ length: 3 }, () =>
        wordFixture({ organizationId: word.organizationId, targetLanguage: "en" }),
      ),
    );

    await pronunciationReviewFixture({
      dueAt: new Date(Date.now() - MS_PER_DAY),
      userId: user.id,
      wordId: word.id,
    });

    await Promise.all(
      words.map((row) => pronunciationReviewFixture({ userId: user.id, wordId: row.id })),
    );

    const result = await getLanguageTodayView({ goalId: goal.id });

    expect(result.status === "ready" && result.today.pronunciation).toStrictEqual({
      count: 4,
      words: [word.word, expect.any(String), expect.any(String)],
    });
  });
});
