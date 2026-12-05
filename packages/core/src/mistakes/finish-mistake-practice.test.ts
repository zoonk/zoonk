import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { mistakeShowing, pickInMistake } from "../_test-utils/shown-choice";
import { answerMistakePractice } from "./answer-mistake-practice";
import { finishMistakePractice } from "./finish-mistake-practice";

/** From the test clock, which some tests freeze at a fixed day. */
const yesterday = () => new Date(Date.now() - 86_400_000);

async function setup() {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

  const [original, extra] = await Promise.all([
    itemFixture({ content: choiceItemContent(), skillId: skill.id }),
    itemFixture({ content: choiceItemContent(), skillId: skill.id }),
  ]);

  const mistake = await mistakeFixture({
    cause: "misread",
    createdAt: yesterday(),
    itemId: original.id,
    skillId: skill.id,
    userId: user.id,
  });

  mockSession(user.id);

  return { extra, mistake, original, skill, user };
}

async function answer({
  attemptId,
  itemId,
  mistakeId,
  right = true,
  run,
}: {
  attemptId?: string;
  itemId: string;
  mistakeId: string;
  right?: boolean;
  run?: { answerIds: string[]; goalId?: string };
}): Promise<string> {
  const originalMistake = await prisma.mistake.findUniqueOrThrow({ where: { id: mistakeId } });

  const target =
    originalMistake.itemId === itemId
      ? originalMistake
      : await mistakeFixture({
          createdAt: yesterday(),
          itemId,
          skillId: originalMistake.skillId,
          userId: originalMistake.userId,
        });

  const choice = await pickInMistake({ mistakeId: target.id, right });

  const result = await answerMistakePractice({
    input: {
      answer: choice,
      attemptId,
      durationMs: 20_000,
      itemId,
      run,
      showing: await mistakeShowing(target.id),
      timeZone: "UTC",
    },
    mistakeId: target.id,
  });

  if (result.status !== "ready") {
    throw new Error(`The answer wasn't graded: ${result.status}`);
  }

  return result.feedback.answerId;
}

function loadToday(userId: string) {
  return prisma.dailyProgress.findUnique({
    where: { userDate: { date: getDateInTimeZone({ date: new Date(), timeZone: "UTC" }), userId } },
  });
}

function loadRuns(userId: string) {
  return prisma.learningEvent.findMany({ where: { lessonKind: "mistakePractice", userId } });
}

describe(finishMistakePractice, () => {
  it("counts a run like practice: today's totals, a learning day, Brain Power and the ledger", async () => {
    const { extra, mistake, original, user } = await setup();

    const answerIds = [
      await answer({ itemId: original.id, mistakeId: mistake.id }),
      await answer({ itemId: extra.id, mistakeId: mistake.id, right: false }),
    ];

    const result = await finishMistakePractice({ answerIds, timeZone: "UTC" });

    expect(result).toMatchObject({
      result: {
        brainPower: 2,
        correct: 1,
        queue: null,
        story: { beats: [{ correct: 1, kind: "done", mistakesFixed: 1, total: 2 }] },
        total: 2,
      },
      status: "ready",
    });

    const seconds = result.status === "ready" ? result.result.seconds : 0;

    expect(seconds).toBeGreaterThanOrEqual(20);

    await expect(loadToday(user.id)).resolves.toMatchObject({
      brainPowerEarned: 2,
      correctAnswers: 1,
      incorrectAnswers: 1,
      lessonsCompleted: 1,
      timeSpentSeconds: seconds,
    });

    const progress = await prisma.userProgress.findUniqueOrThrow({ where: { userId: user.id } });

    expect(progress.totalBrainPower).toBe(2n);
    expect(progress.currentEnergy).toBeCloseTo(0.1);

    const runs = await loadRuns(user.id);

    expect(runs).toHaveLength(1);

    expect(runs[0]).toMatchObject({
      brainPower: 2,
      correctAnswers: 1,
      incorrectAnswers: 1,
      kind: "questions",
      seconds,
    });

    expect(runs[0]?.endedAt).not.toBeNull();
    expect(runs[0]?.energyDelta).toBeCloseTo(0.1);
  });

  it("counts a run once, however often or however fast it's finished", async () => {
    freezeClock();

    const { extra, mistake, original, user } = await setup();

    const first = await answer({ itemId: original.id, mistakeId: mistake.id });
    const second = await answer({ itemId: extra.id, mistakeId: mistake.id });
    const input = { answerIds: [first, second], timeZone: "UTC" };

    const [once, twice] = await Promise.all([
      finishMistakePractice(input),
      finishMistakePractice(input),
    ]);

    expect(twice).toStrictEqual(once);
    await expect(finishMistakePractice(input)).resolves.toStrictEqual(once);

    await expect(loadRuns(user.id)).resolves.toHaveLength(1);

    await expect(loadToday(user.id)).resolves.toMatchObject({
      correctAnswers: 2,
      lessonsCompleted: 1,
    });
  });

  it("grows one run as it's finished after every answer, counting each answer once", async () => {
    freezeClock();

    const { extra, mistake, original, user } = await setup();

    const first = await answer({ itemId: original.id, mistakeId: mistake.id });

    await expect(
      finishMistakePractice({ answerIds: [first], timeZone: "UTC" }),
    ).resolves.toMatchObject({ result: { brainPower: 2, correct: 1, total: 1 }, status: "ready" });

    await expect(loadToday(user.id)).resolves.toMatchObject({ lessonsCompleted: 1 });

    const second = await answer({ itemId: extra.id, mistakeId: mistake.id });

    await expect(
      finishMistakePractice({ answerIds: [first, second], ended: true, timeZone: "UTC" }),
    ).resolves.toMatchObject({ result: { brainPower: 6, correct: 2, total: 2 }, status: "ready" });

    await expect(loadToday(user.id)).resolves.toMatchObject({
      brainPowerEarned: 6,
      correctAnswers: 2,
      incorrectAnswers: 0,
      lessonsCompleted: 1,
    });

    const runs = await loadRuns(user.id);

    expect(runs).toMatchObject([{ brainPower: 6, correctAnswers: 2, incorrectAnswers: 0 }]);

    expect(
      String((runs[0]?.contentIds as { answerIds?: string } | undefined)?.answerIds)
        .split(",")
        .toSorted(),
    ).toStrictEqual([first, second].toSorted());
  });

  it("keeps earlier answers when an overlapping finish extends a run", async () => {
    freezeClock();
    const { mistake, user } = await setup();

    const savedAnswer = async (secondsAgo: number) => {
      const attempt = await attemptFixture({
        answer: { practiceMistakeId: mistake.id },
        answeredAt: new Date(Date.now() - secondsAgo * 1000),
        durationMs: 1000,
        evidence: "replay",
        userId: user.id,
      });

      return attempt.id;
    };

    const [first, second, third] = await Promise.all([
      savedAnswer(60),
      savedAnswer(40),
      savedAnswer(20),
    ]);

    await finishMistakePractice({ answerIds: [first, second], timeZone: "UTC" });
    await finishMistakePractice({ answerIds: [second, third], timeZone: "UTC" });
    const replay = await finishMistakePractice({ answerIds: [first], timeZone: "UTC" });

    expect(replay).toMatchObject({
      result: { brainPower: 12, correct: 3, seconds: 61, total: 3 },
      status: "ready",
    });

    await expect(loadRuns(user.id)).resolves.toMatchObject([
      { contentIds: { answerIds: [first, second, third].join(",") }, correctAnswers: 3 },
    ]);

    await expect(loadToday(user.id)).resolves.toMatchObject({
      brainPowerEarned: 12,
      correctAnswers: 3,
      lessonsCompleted: 1,
      timeSpentSeconds: 61,
    });
  });

  it("files a run that goes past midnight under the day it ended, as the ledger dates every activity", async () => {
    freezeClock();
    vi.setSystemTime(new Date("2026-11-10T23:59:00Z"));

    const { extra, mistake, original, user } = await setup();
    const first = await answer({ itemId: original.id, mistakeId: mistake.id });
    await finishMistakePractice({ answerIds: [first], timeZone: "UTC" });

    vi.setSystemTime(new Date("2026-11-11T00:01:00Z"));
    const second = await answer({ itemId: extra.id, mistakeId: mistake.id });
    await finishMistakePractice({ answerIds: [first, second], ended: true, timeZone: "UTC" });

    await expect(loadRuns(user.id)).resolves.toMatchObject([
      { hour: 0, localDate: new Date("2026-11-11T00:00:00Z"), weekday: 3 },
    ]);
  });

  it("counts the run as each answer that names it is saved, and the end adds nothing twice", async () => {
    freezeClock();

    const { extra, mistake, original, user } = await setup();
    const run = { answerIds: [] };
    const first = await answer({ itemId: original.id, mistakeId: mistake.id, run });

    await expect(loadRuns(user.id)).resolves.toMatchObject([{ brainPower: 2, correctAnswers: 1 }]);
    await expect(loadToday(user.id)).resolves.toMatchObject({ lessonsCompleted: 1 });

    const second = await answer({
      itemId: extra.id,
      mistakeId: mistake.id,
      run: { answerIds: [first] },
    });

    await expect(
      finishMistakePractice({ answerIds: [first, second], ended: true, timeZone: "UTC" }),
    ).resolves.toMatchObject({ result: { brainPower: 6, correct: 2, total: 2 }, status: "ready" });

    await expect(loadToday(user.id)).resolves.toMatchObject({
      brainPowerEarned: 6,
      correctAnswers: 2,
      lessonsCompleted: 1,
    });

    await expect(loadRuns(user.id)).resolves.toMatchObject([
      { brainPower: 6, correctAnswers: 2, incorrectAnswers: 0 },
    ]);
  });

  it("says what each answer's count reached, for the run's end to celebrate with its own", async () => {
    const { mistake, original, user } = await setup();

    await prisma.userProgress.create({
      data: {
        currentEnergy: 79.95,
        lastActiveAt: new Date(),
        totalBrainPower: 2499n,
        userId: user.id,
      },
    });

    const answered = await answerMistakePractice({
      input: {
        answer: await pickInMistake({ mistakeId: mistake.id }),
        durationMs: 20_000,
        itemId: original.id,
        run: { answerIds: [] },
        showing: await mistakeShowing(mistake.id),
        timeZone: "UTC",
      },
      mistakeId: mistake.id,
    });

    expect(answered).toMatchObject({
      feedback: { reached: { energy: 80, level: { color: "yellow", level: 1 } } },
    });

    const answerId = answered.status === "ready" ? answered.feedback.answerId : "";

    await prisma.milestone.deleteMany({ where: { key: "yellow", kind: "belt", userId: user.id } });

    await expect(
      finishMistakePractice({ answerIds: [answerId], ended: true, timeZone: "UTC" }),
    ).resolves.toMatchObject({
      result: {
        ceremony: { key: "yellow", kind: "belt" },
        reached: { energy: null, level: null },
        story: {
          beats: [
            { kind: "done", mistakesFixed: 1 },
            { brainPower: 2501, color: "yellow", kind: "level", level: 1 },
            { kind: "energy", reached: 80 },
            { key: "yellow", kind: "milestone", milestoneKind: "belt" },
          ],
        },
      },
    });
  });

  it("records and counts an answer sent again with its id once", async () => {
    freezeClock();

    const { mistake, original, user } = await setup();
    const attemptId = randomUUID();
    const sent = { attemptId, itemId: original.id, mistakeId: mistake.id };

    const first = await answer({ ...sent, run: { answerIds: [] } });
    const again = await answer({ ...sent, run: { answerIds: [] } });

    expect(again).toBe(first);
    await expect(prisma.attempt.count({ where: { userId: user.id } })).resolves.toBe(1);

    await expect(loadRuns(user.id)).resolves.toMatchObject([
      { brainPower: 2, correctAnswers: 1, incorrectAnswers: 0 },
    ]);

    await expect(loadToday(user.id)).resolves.toMatchObject({
      brainPowerEarned: 2,
      correctAnswers: 1,
      lessonsCompleted: 1,
    });
  });

  it("saves an answer whose run can't be counted, such as one filed under another learner's goal", async () => {
    const { mistake, original, user } = await setup();
    const other = await userFixture();
    const theirs = await goalFixture({ userId: other.id });

    await answer({
      itemId: original.id,
      mistakeId: mistake.id,
      run: { answerIds: [], goalId: theirs.id },
    });

    await expect(prisma.attempt.count({ where: { userId: user.id } })).resolves.toBe(1);
    await expect(loadRuns(user.id)).resolves.toStrictEqual([]);
  });

  it("won't count another learner's answers", async () => {
    const { mistake, original } = await setup();
    const answerId = await answer({ itemId: original.id, mistakeId: mistake.id });
    const stranger = await userFixture();

    mockSession(stranger.id);

    await expect(
      finishMistakePractice({ answerIds: [answerId], timeZone: "UTC" }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(loadRuns(stranger.id)).resolves.toHaveLength(0);
    await expect(loadToday(stranger.id)).resolves.toBeNull();
  });

  it("won't count answers given outside mistake practice", async () => {
    const { user } = await setup();
    const otherSkill = await skillFixture();
    const otherItem = await itemFixture({ content: choiceItemContent(), skillId: otherSkill.id });

    const elsewhere = await attemptFixture({
      isCorrect: true,
      itemId: otherItem.id,
      skillId: otherSkill.id,
      userId: user.id,
    });

    await expect(
      finishMistakePractice({ answerIds: [elsewhere.id], timeZone: "UTC" }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(loadRuns(user.id)).resolves.toHaveLength(0);
  });

  it("files the run under the learner's own goal only", async () => {
    const { mistake, original, user } = await setup();
    const answerId = await answer({ itemId: original.id, mistakeId: mistake.id });

    const [goal, strangersGoal] = await Promise.all([
      goalFixture({ userId: user.id }),
      userFixture().then((stranger) => goalFixture({ userId: stranger.id })),
    ]);

    await expect(
      finishMistakePractice({ answerIds: [answerId], goalId: strangersGoal.id, timeZone: "UTC" }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await finishMistakePractice({ answerIds: [answerId], goalId: goal.id, timeZone: "UTC" });

    await expect(loadRuns(user.id)).resolves.toMatchObject([{ goalId: goal.id }]);
  });

  it("needs a signed-in learner", async () => {
    mockSession(null);

    await expect(
      finishMistakePractice({ answerIds: [crypto.randomUUID()], timeZone: "UTC" }),
    ).resolves.toStrictEqual({ status: "unauthorized" });
  });
});
