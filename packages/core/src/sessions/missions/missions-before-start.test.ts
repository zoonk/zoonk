import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { ONE_SECOND_RECORDING } from "@zoonk/testing/fixtures/recordings";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { judgeHears } from "../../_test-utils/pronunciation-judge";
import { startLanguageConversation } from "../../language/conversations/start-language-conversation";
import { practiceMistakePattern } from "../../language/patterns/practice-mistake-pattern";
import { answerPronunciationReview } from "../../language/pronunciation/answer-pronunciation-review";
import { finishPronunciationRound } from "../../language/pronunciation/finish-pronunciation-round";
import { createLessonQuestion } from "../../lesson-questions/create-lesson-question";
import { getToday } from "../../view-models/today/get-today";
import { SESSION_NOW, SESSION_TODAY } from "../_test-utils/session-goal";
import { readMissionDocument } from "./catalog";

const TIME_ZONE = "UTC";

async function readShownMissions(goalId: string) {
  const result = await getToday({ goalId, timeZone: TIME_ZONE });

  if (result.status !== "ready") {
    throw new Error(`Expected Today, got ${result.status}`);
  }

  return result.today.missions.map((mission) => mission.kind);
}

async function readSavedMissions(goalId: string) {
  const days = await prisma.studySession.findMany({ where: { goalId } });
  return days.map((day) => readMissionDocument(day.missions)?.picks.map((pick) => pick.kind));
}

function patternFixture({ goalId, userId }: { goalId: string; userId: string }) {
  return prisma.mistakePattern.create({
    data: {
      content: {
        contrast: [],
        drill: [
          {
            answer: "for",
            feedback: "Use for with a length of time.",
            options: ["for", "since"],
            sentence: "I've lived here ___ two years.",
          },
        ],
        examples: [],
        rule: "Use for with durations.",
      },
      createdAt: new Date(SESSION_NOW.getTime() - MS_PER_DAY),
      goalId,
      kind: "pattern",
      language: "en",
      model: "test",
      promptVersion: "test",
      runId: "test",
      title: "Since and for",
      userId,
    },
  });
}

function drillInput() {
  return { answers: ["for"], requestId: crypto.randomUUID(), timeZone: TIME_ZONE };
}

async function dueWordFixture(userId: string) {
  const organization = await aiOrganizationFixture();

  const word = await wordFixture({
    organizationId: organization.id,
    targetLanguage: "en",
    word: `rent${crypto.randomUUID().slice(0, 8)}`,
  });

  const sentence = `I said ${word.word} today.`;

  judgeHears({
    transcript: sentence,
    words: sentence
      .split(" ")
      .map((text) => ({ heard: null, issue: null, status: "correct", text })),
  });

  // Answers run concurrently, so every transcription hears the sentence and the verdicts above decide.
  vi.mocked(transcribeSpeech).mockResolvedValue({ data: { text: "I said rent today." } } as Awaited<
    ReturnType<typeof transcribeSpeech>
  >);

  return pronunciationReviewFixture({ userId, wordId: word.id });
}

function answerWord({
  goalId,
  reviewId,
  roundId = crypto.randomUUID(),
}: {
  goalId: string;
  reviewId: string;
  roundId?: string;
}) {
  return answerPronunciationReview({
    audio: { bytes: ONE_SECOND_RECORDING, mediaType: "audio/webm;codecs=opus" },
    fields: {
      attemptId: crypto.randomUUID(),
      durationMs: 1200,
      goalId,
      roundId,
      timeZone: TIME_ZONE,
    },
    reviewId,
  });
}

describe("an activity done from Today before the learner starts the day", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: SESSION_NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("credits a question to the buddy to the day Today showed", async () => {
    const [{ goal, user }, { lesson }] = await Promise.all([
      languageGoalFixture(),
      playableLessonFixture(),
    ]);

    mockSession(user.id);

    // Offered lately, so the buddy's turn comes next.
    await studySessionFixture({
      goalId: goal.id,
      localDate: new Date(SESSION_TODAY.getTime() - MS_PER_DAY),
      missions: {
        picks: (["practice", "pronunciation", "call"] as const).map((kind) => ({
          anchor: {},
          kind,
          total: 1,
        })),
        source: "path",
        version: 1,
      },
      userId: user.id,
    });

    const shown = await readShownMissions(goal.id);

    expect(shown).toContain("askBuddy");

    const question = await createLessonQuestion({
      input: { context: { kind: "lesson" }, question: "Why?", requestId: crypto.randomUUID() },
      target: { kind: "lesson", lessonId: lesson.id },
    });

    expect(question).toMatchObject({
      missionMoment: { completed: ["askBuddy"] },
      status: "created",
    });

    await expect(readSavedMissions(goal.id)).resolves.toContainEqual(shown);
  });

  it("saves a language goal's day when a practice call starts", async () => {
    const { goal, renting, user } = await languageGoalFixture();
    mockSession(user.id);

    const shown = await readShownMissions(goal.id);

    await expect(
      startLanguageConversation({
        chapterId: renting.id,
        goalId: goal.id,
        kind: "practice",
        minutes: 1,
      }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(readSavedMissions(goal.id)).resolves.toStrictEqual([shown]);
  });

  it("credits a pronunciation round to the shown day after travel, only for its own goal", async () => {
    const round = await languageGoalFixture();
    const { user } = round;
    const newer = await languageGoalFixture({ userId: user.id });

    await Promise.all([
      prisma.goal.update({
        data: { timezone: "Pacific/Kiritimati", updatedAt: new Date(SESSION_NOW.getTime() - 1000) },
        where: { id: round.goal.id },
      }),
      prisma.goal.update({
        data: { timezone: TIME_ZONE, updatedAt: SESSION_NOW },
        where: { id: newer.goal.id },
      }),
      learningProfileFixture({ activeGoalId: round.goal.id, userId: user.id }),
      dailyProgressFixtureMany(
        Array.from({ length: 14 }, (_, index) => ({
          date: new Date(SESSION_TODAY.getTime() - (index + 1) * MS_PER_DAY),
          timeSpentSeconds: 600,
          userId: user.id,
        })),
      ),
    ]);

    const review = await dueWordFixture(user.id);
    mockSession(user.id);

    const shown = await readShownMissions(round.goal.id);

    expect(shown).toContain("pronunciation");

    const roundId = crypto.randomUUID();

    await expect(
      answerWord({ goalId: round.goal.id, reviewId: review.id, roundId }),
    ).resolves.toMatchObject({ status: "graded" });

    await expect(
      finishPronunciationRound({ input: { goalId: round.goal.id, timeZone: TIME_ZONE }, roundId }),
    ).resolves.toMatchObject({
      result: { missionMoment: { completed: ["pronunciation"] } },
      status: "ready",
    });

    await expect(
      prisma.studySession.findMany({ where: { goalId: round.goal.id } }),
    ).resolves.toMatchObject([{ localDate: SESSION_TODAY }]);

    await expect(
      Promise.all([readSavedMissions(round.goal.id), readSavedMissions(newer.goal.id)]),
    ).resolves.toStrictEqual([[shown], []]);
  });

  it("saves no day for a round naming another learner's goal or one not learning the word's language", async () => {
    const [{ user }, other] = await Promise.all([languageGoalFixture(), languageGoalFixture()]);

    const spanish = await goalFixture({
      kind: "language",
      targetLanguage: "es",
      timezone: TIME_ZONE,
      userId: user.id,
    });

    const reviews = [await dueWordFixture(user.id), await dueWordFixture(user.id)];
    mockSession(user.id);

    await expect(
      Promise.all([
        answerWord({ goalId: other.goal.id, reviewId: reviews[0]?.id ?? "" }),
        answerWord({ goalId: spanish.id, reviewId: reviews[1]?.id ?? "" }),
      ]),
    ).resolves.toMatchObject([{ status: "graded" }, { status: "graded" }]);

    await expect(
      prisma.studySession.count({ where: { userId: { in: [user.id, other.user.id] } } }),
    ).resolves.toBe(0);
  });

  it("saves nothing for a paused goal or one whose day can't open, and the drill still counts", async () => {
    const user = await userFixture();

    const [paused, unplanned] = await Promise.all([
      languageGoalFixture({ userId: user.id }).then(({ goal }) =>
        prisma.goal.update({ data: { status: "paused" }, where: { id: goal.id } }),
      ),
      goalFixture({ kind: "language", targetLanguage: "en", timezone: TIME_ZONE, userId: user.id }),
    ]);

    mockSession(user.id);

    const patterns = await Promise.all(
      [paused, unplanned].map((goal) => patternFixture({ goalId: goal.id, userId: user.id })),
    );

    const drilled = await Promise.all(
      patterns.map((pattern) =>
        practiceMistakePattern({ input: drillInput(), patternId: pattern.id }),
      ),
    );

    expect(drilled).toMatchObject([
      { result: { correct: 1, missionMoment: null }, status: "ready" },
      { result: { correct: 1, missionMoment: null }, status: "ready" },
    ]);

    await expect(prisma.studySession.count({ where: { userId: user.id } })).resolves.toBe(0);
  });
});
