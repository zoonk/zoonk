import { prisma } from "@zoonk/db";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { mistakeShowing, pickInMistake } from "../_test-utils/shown-choice";
import { analytics } from "../_test-utils/test-boundaries";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { finishMistakePractice } from "../mistakes/finish-mistake-practice";
import { answerBlockInOrder } from "./_test-utils/answer-block";
import { getTodayStudySession } from "./_test-utils/open-today";
import {
  SESSION_NOW,
  daysAgo,
  dueSkillFixture,
  sessionGoalFixture,
} from "./_test-utils/session-goal";
import { answerStudyQuestion } from "./answer-study-question";
import { BRAIN_POWER_BONUS } from "./brain-power";
import { finishStudyBlock } from "./finish-study-block";
import { getStudyBlock } from "./get-study-block";
import { startStudyBlock } from "./start-study-block";

async function setup() {
  const user = await userFixture();
  const fixture = await sessionGoalFixture({ challengesDone: true, lessons: 2, userId: user.id });
  const [firstSkill] = fixture.skills;

  const mistake = await mistakeFixture({
    createdAt: daysAgo(1),
    itemId: fixture.items[3]?.id,
    skillId: fixture.skills[1]?.id,
    userId: user.id,
  });

  await Promise.all([
    prisma.planItem.update({ data: { status: "done" }, where: { id: fixture.planItems[0]?.id } }),
    dueSkillFixture({ skillId: firstSkill?.id ?? "", userId: user.id }),
  ]);

  mockSession(user.id);
  const result = await getTodayStudySession({ goalId: fixture.goal.id });

  if (result.status !== "ready") {
    throw new Error("Expected today's session");
  }

  return { ...fixture, mistake, session: result.session, user };
}

const LESSON_POWER = 30;

async function playReview({ blockId, sessionId }: { blockId: string; sessionId: string }) {
  await expect(
    answerStudyQuestion({
      blockId,
      input: { answer: { selectedIndex: 0 }, durationMs: 1000, itemId: crypto.randomUUID() },
      sessionId,
    }),
  ).resolves.toStrictEqual({ status: "blockNotActive" });

  await startStudyBlock({ blockId, input: {}, sessionId });
  const answers = await answerBlockInOrder({ blockId, sessionId });

  expect(answers.at(-1)).toMatchObject({ feedback: { isCorrect: true }, status: "ready" });

  await expect(finishStudyBlock({ blockId, input: {}, sessionId })).resolves.toMatchObject({
    completion: { capsulesOpened: 1, fullMeal: { paid: false }, sessionCompleted: false },
    status: "ready",
  });
}

async function playLesson({
  blockId,
  lessonId,
  sessionId,
  userId,
}: {
  blockId: string;
  lessonId: string;
  sessionId: string;
  userId: string;
}) {
  await startStudyBlock({ blockId, input: {}, sessionId });

  await expect(finishStudyBlock({ blockId, input: {}, sessionId })).resolves.toStrictEqual({
    status: "lessonNotFinished",
  });

  await learningEventFixture({
    brainPower: LESSON_POWER,
    contentIds: { lessonId },
    endedAt: new Date(),
    userId,
  });

  await expect(finishStudyBlock({ blockId, input: {}, sessionId })).resolves.toMatchObject({
    completion: { brainPower: LESSON_POWER + BRAIN_POWER_BONUS.fullMeal, fullMeal: { paid: true } },
    status: "ready",
  });
}

async function playNotebook({
  blockId,
  mistakeId,
  itemId,
}: {
  blockId: string;
  mistakeId: string;
  itemId: string;
}) {
  const answer = await answerMistakePractice({
    input: {
      answer: await pickInMistake({ mistakeId }),
      durationMs: 2000,
      itemId,
      run: { answerIds: [], blockId },
      showing: await mistakeShowing(mistakeId),
      timeZone: "UTC",
    },
    mistakeId,
  });

  if (answer.status !== "ready") {
    throw new Error("The original must be answered");
  }

  expect(answer.feedback.fixed).toBe(true);

  const finished = await finishMistakePractice({
    answerIds: [answer.feedback.answerId],
    blockId,
    ended: true,
    timeZone: "UTC",
  });

  if (finished.status !== "ready") {
    throw new Error("Notebook practice must count");
  }

  return finished.result.brainPower;
}

describe("study session blocks", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("pays a short day's review and lesson missions once, then finishes its mistake practice", async () => {
    const flush = runDeferredWork();
    const { lessons, mistake, session, user } = await setup();
    const [mistakes, review, learn] = session.blocks.map((block) => block.id);

    expect(session.blocks.map((block) => block.kind)).toStrictEqual([
      "practice",
      "review",
      "learn",
    ]);

    await playReview({ blockId: review ?? "", sessionId: session.id });

    await flush();

    expect(analytics.trackServerEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Capsule Opened",
        properties: { days_since_sealed: 0, lesson_id: lessons[0]?.id },
      }),
    );

    await playLesson({
      blockId: learn ?? "",
      lessonId: lessons[1]?.id ?? "",
      sessionId: session.id,
      userId: user.id,
    });

    const notebookPower = await playNotebook({
      blockId: mistakes ?? "",
      itemId: mistake.itemId ?? "",
      mistakeId: mistake.id,
    });

    const [stored, fixed, events, progress] = await Promise.all([
      prisma.studySession.findUniqueOrThrow({
        include: { blocks: true },
        where: { id: session.id },
      }),
      prisma.mistake.findUniqueOrThrow({ where: { id: mistake.id } }),
      prisma.learningEvent.findMany({ where: { userId: user.id } }),
      prisma.userProgress.findUniqueOrThrow({ where: { userId: user.id } }),
    ]);

    expect(stored.status).toBe("completed");
    expect(stored.fullMealAt).not.toBeNull();
    expect(fixed.status).toBe("fixed");

    const sessionRow = events.find((event) => event.kind === "session");

    expect(sessionRow).toMatchObject({ brainPower: BRAIN_POWER_BONUS.fullMeal });
    expect(sessionRow?.endedAt).not.toBeNull();
    expect(events.filter((event) => event.lessonKind === "capsule")).toHaveLength(1);

    const blocksPower = stored.blocks.reduce((sum, block) => sum + block.brainPower, 0);

    expect(blocksPower).toBeGreaterThan(LESSON_POWER);

    expect(Number(progress.totalBrainPower)).toBe(
      blocksPower - LESSON_POWER + BRAIN_POWER_BONUS.fullMeal + notebookPower,
    );
  });

  it("settles a block once and says what's missing before it can finish", async () => {
    const { session, user } = await setup();
    const review = session.blocks.find((block) => block.kind === "review");
    const blockId = review?.id ?? "";

    await startStudyBlock({ blockId, input: {}, sessionId: session.id });

    await expect(
      finishStudyBlock({ blockId, input: {}, sessionId: session.id }),
    ).resolves.toStrictEqual({ status: "noAnswers" });

    const [first] = await answerBlockInOrder({ blockId, sessionId: session.id });

    expect(first?.status).toBe("ready");

    const detail = await getStudyBlock({ blockId, sessionId: session.id });
    const itemId = detail.status === "ready" ? (detail.detail.questions[0]?.itemId ?? "") : "";

    await expect(
      answerStudyQuestion({
        blockId,
        input: { answer: { selectedIndex: 0 }, durationMs: 1000, itemId },
        sessionId: session.id,
      }),
    ).resolves.toStrictEqual({ status: "alreadyAnswered" });

    const [once, twice] = await Promise.all([
      finishStudyBlock({ blockId, input: {}, sessionId: session.id }),
      finishStudyBlock({ blockId, input: {}, sessionId: session.id }),
    ]);

    expect([
      ["blockFinished", "ready"],
      ["ready", "ready"],
    ]).toContainEqual([once.status, twice.status].toSorted());

    await expect(
      prisma.learningEvent.count({
        where: { kind: "review", lessonKind: "capsule", userId: user.id },
      }),
    ).resolves.toBe(1);
  });

  it("keeps a lesson check answer separate from the same study block question", async () => {
    const { session, user } = await setup();
    const blockId = session.blocks.find((block) => block.kind === "review")?.id ?? "";
    const sessionId = session.id;

    await startStudyBlock({ blockId, input: {}, sessionId });
    const detail = await getStudyBlock({ blockId, sessionId });
    const itemId = detail.status === "ready" ? detail.detail.questions[0]?.itemId : undefined;

    if (!itemId) {
      throw new Error("Expected a study block question");
    }

    await attemptFixture({ fromLesson: true, itemId, studySessionId: sessionId, userId: user.id });

    await expect(getStudyBlock({ blockId, sessionId })).resolves.toMatchObject({
      detail: {
        questions: expect.arrayContaining([expect.objectContaining({ answered: null, itemId })]),
      },
      status: "ready",
    });

    await expect(finishStudyBlock({ blockId, input: {}, sessionId })).resolves.toStrictEqual({
      status: "noAnswers",
    });

    const answers = await answerBlockInOrder({ blockId, sessionId });

    expect(answers[0]).toMatchObject({ feedback: { isCorrect: true }, status: "ready" });

    await expect(finishStudyBlock({ blockId, input: {}, sessionId })).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("keeps sessions private to their learner", async () => {
    const { session } = await setup();
    const stranger = await userFixture();

    mockSession(stranger.id);

    await expect(
      getStudyBlock({ blockId: session.blocks[0]?.id ?? "", sessionId: session.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      startStudyBlock({ blockId: session.blocks[0]?.id ?? "", input: {}, sessionId: session.id }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
