import { prisma } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTestCalls,
  connectTestCall,
  testCallCompletionInput,
} from "../_test-utils/connect-test-call";
import { mockSession } from "../_test-utils/mock-session";
import { reviewRunsInline } from "../_test-utils/review-runs";
import { completeLanguageConversation } from "../language/conversations/complete-language-conversation";
import { getLanguageConversation } from "../language/conversations/get-language-conversation";
import {
  openLanguageCheckpointCall,
  startLanguageConversation,
} from "../language/conversations/start-language-conversation";
import { getTodayStudySession } from "../sessions/_test-utils/open-today";
import {
  SESSION_NOW,
  checkpointItemFixture,
  daysAgo,
  sessionGoalFixture,
} from "../sessions/_test-utils/session-goal";
import { readBlockPayload } from "../sessions/block-payload";
import { toDayBlockRef } from "../sessions/day-block";
import { setStudyBlockSkipped } from "../sessions/set-study-block-skipped";
import { startStudyBlock } from "../sessions/start-study-block";
import { getTodayView } from "../view-models/today/get-today-view";
import { CHECKPOINT_QUESTIONS } from "./checkpoint-rules";
import { getChallenge } from "./get-challenge";
import { getWeeklyChallenge } from "./get-weekly-challenge";
import { startChallenge } from "./start-challenge";

function plusFixture(userId: string) {
  return prisma.subscription.create({
    data: { plan: "plus", provider: "zoonk", referenceId: userId, status: "active" },
  });
}

function cancelPlus(userId: string) {
  return prisma.subscription.updateMany({
    data: { status: "canceled" },
    where: { referenceId: userId },
  });
}

async function startWeeklyCall(blockId: string) {
  const started = await startLanguageConversation({ blockId, kind: "checkpoint" });

  if (started.status !== "ready") {
    throw new Error(`Expected the call to start, got ${started.status}`);
  }

  await connectTestCall(started.conversationId);
  return started.conversationId;
}

async function readTodayWeekly({ goalId, planItemId }: { goalId: string; planItemId: string }) {
  const today = await getTodayView({ goalId, timeZone: "UTC" });

  if (today.status !== "ready") {
    throw new Error(`Expected Today, got ${today.status}`);
  }

  return {
    block: today.today.session.blocks.find((block) => block.planItemId === planItemId),
    card: today.today.weeklyChallenge,
  };
}

function bankQuestions(skillIds: readonly string[]) {
  return Promise.all(
    skillIds.flatMap((skillId) =>
      Array.from({ length: CHECKPOINT_QUESTIONS }, () =>
        itemFixture({ content: choiceItemContent(), skillId }),
      ),
    ),
  );
}

async function weeklyLanguageFixture({ plus, speaking }: { plus: boolean; speaking: number }) {
  const setup = await languageGoalFixture();
  const { checkpoints, goal, items, plan, skills, user } = setup;
  const arrived = [items[0]?.id, items[1]?.id, checkpoints[0]?.id].flatMap((id) => id ?? []);

  const [weekly] = await Promise.all([
    checkpointItemFixture({ kind: "checkpoint", phase: 1, planId: plan.id, position: 100 }),
    prisma.planItem.updateMany({ data: { status: "done" }, where: { id: { in: arrived } } }),
    prisma.goal.update({ data: { timezone: "UTC" }, where: { id: goal.id } }),
    prisma.languageSkillLevel.create({
      data: {
        language: "en",
        score: speaking,
        skill: "speaking",
        startScore: speaking,
        userId: user.id,
      },
    }),
    attemptFixture({ answeredAt: daysAgo(1), skillId: skills[2]?.id, userId: user.id }),
    plus ? plusFixture(user.id) : null,
  ]);

  mockSession(user.id);
  return { ...setup, weekly };
}

async function openWeeklyBlock(goalId: string) {
  const today = await getTodayStudySession({ goalId, timeZone: "UTC" });

  if (today.status !== "ready") {
    throw new Error(`Expected today's session, got ${today.status}`);
  }

  const view = today.session.blocks.find((block) => block.checkpoint?.kind === "weekly");

  if (!view) {
    throw new Error("Expected the weekly challenge in today's session");
  }

  const row = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: view.id } });
  return { row, sessionId: today.session.id, view };
}

describe("the weekly challenge as a call", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(async () => {
    await cleanupTestCalls();
    vi.useRealTimers();
  });

  it("is a call on the current unit for a Plus learner who speaks at A2, with no questions", async () => {
    const { goal, renting, user, weekly } = await weeklyLanguageFixture({
      plus: true,
      speaking: 1,
    });

    const { row, view } = await openWeeklyBlock(goal.id);

    expect(view).toMatchObject({
      checkpoint: { call: true, kind: "weekly", mock: false },
      estimatedMinutes: 6,
      questions: 0,
      waitReason: null,
    });

    expect(readBlockPayload(row)).toMatchObject({
      checkpoint: { call: true, kind: "weekly", passMark: 0 },
      itemIds: [],
      planItemId: weekly.id,
    });

    await expect(getChallenge({ input: {}, planItemId: weekly.id })).resolves.toMatchObject({
      challenge: {
        blockId: row.id,
        call: { level: "A2", minutes: 2 },
        kind: "weekly",
        passMark: null,
        questions: 0,
      },
      status: "ready",
    });

    const started = await startLanguageConversation({ blockId: row.id, kind: "checkpoint" });

    if (started.status !== "ready") {
      throw new Error(`Expected the call to start, got ${started.status}`);
    }

    await expect(
      prisma.languageConversation.findUniqueOrThrow({ where: { id: started.conversationId } }),
    ).resolves.toMatchObject({
      chapterId: renting.id,
      kind: "checkpoint",
      level: "A2",
      minutes: 2,
      studyBlockId: row.id,
      userId: user.id,
    });
  });

  it("says it's the weekly challenge while its unit's call is still being written", async () => {
    const { goal, renting } = await weeklyLanguageFixture({ plus: true, speaking: 2 });
    const { row } = await openWeeklyBlock(goal.id);

    await expect(openLanguageCheckpointCall(row.id)).resolves.toStrictEqual({
      challenge: "weekly",
      status: "preparing",
      unitTitle: renting.title,
    });
  });

  it("is finished, not won: getting nothing across still completes the block and the week", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: true, speaking: 1 });
    const { row } = await openWeeklyBlock(goal.id);
    const started = await startLanguageConversation({ blockId: row.id, kind: "checkpoint" });

    if (started.status !== "ready") {
      throw new Error(`Expected the call to start, got ${started.status}`);
    }

    const { conversationId } = started;
    await connectTestCall(conversationId);
    vi.setSystemTime(new Date(Date.now() + 120_000));

    await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, {
        spokenSeconds: 90,
        turns: [],
        usedHelp: false,
      }),
      runs: reviewRunsInline,
    });

    const [block, item, event] = await Promise.all([
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: row.id } }),
      prisma.planItem.findUniqueOrThrow({ where: { id: weekly.id } }),
      prisma.learningEvent.findFirstOrThrow({ where: { kind: "checkpoint", userId: user.id } }),
    ]);

    expect(block.status).toBe("completed");
    expect(readBlockPayload(block).milestoneReward).toMatchObject({ bossWon: false });
    expect(item.status).toBe("done");
    expect(event).toMatchObject({ correctAnswers: 0, lessonKind: "weeklyChallenge" });

    const read = await getLanguageConversation(conversationId);

    expect(read).toMatchObject({
      conversation: { challenge: "weekly", result: { passed: true } },
      status: "ready",
    });

    expect(
      read.status === "ready" && read.conversation.objectives.some((objective) => objective.met),
    ).toBe(false);
  });

  it("completes the scheduled conversation with its own stars and no checkpoint prize", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: true, speaking: 1 });

    await prisma.planItem.update({
      data: {
        facts: {
          minutes: 6,
          parts: { checkpoint: 0, practice: 0, unwritten: 0, written: 6 },
          schemaVersion: 1,
          skillIds: [],
          weeklyActivity: "conversation",
        },
      },
      where: { id: weekly.id },
    });

    const { row } = await openWeeklyBlock(goal.id);
    const conversationId = await startWeeklyCall(row.id);
    vi.setSystemTime(new Date(Date.now() + 120_000));

    const result = await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, {
        spokenSeconds: 90,
        turns: [],
        usedHelp: false,
      }),
      runs: reviewRunsInline,
    });

    expect(result).toMatchObject({
      conversation: { challenge: null, kind: "practice", result: { brainPower: 0, stars: 2 } },
      status: "completed",
    });

    const [item, event] = await Promise.all([
      prisma.planItem.findUniqueOrThrow({ where: { id: weekly.id } }),
      prisma.learningEvent.findFirstOrThrow({ where: { kind: "conversation", userId: user.id } }),
    ]);

    expect(item.status).toBe("done");
    expect(event).toMatchObject({ brainPower: 0, lessonKind: null });
  });

  it("shows that a saved, unstarted conversation requires Plus after it lapses", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: true, speaking: 1 });

    await prisma.planItem.update({
      data: {
        facts: {
          minutes: 6,
          parts: { checkpoint: 0, practice: 0, unwritten: 0, written: 6 },
          schemaVersion: 1,
          skillIds: [],
          weeklyActivity: "conversation",
        },
      },
      where: { id: weekly.id },
    });

    await openWeeklyBlock(goal.id);
    await cancelPlus(user.id);

    await expect(getTodayView({ goalId: goal.id, timeZone: "UTC" })).resolves.toMatchObject({
      status: "ready",
      today: {
        weeklyActivities: [
          { access: "plusRequired", activity: "conversation", planItemId: weekly.id },
        ],
      },
    });

    await expect(startChallenge({ input: {}, planItemId: weekly.id })).resolves.toStrictEqual({
      status: "plusRequired",
    });
  });

  it.each([
    { learner: "a Plus learner at A1", plus: true, speaking: 0 },
    { learner: "a free learner at A2", plus: false, speaking: 1 },
  ])("stays the week's questions for $learner", async ({ plus, speaking }) => {
    const { goal } = await weeklyLanguageFixture({ plus, speaking });
    const { row, view } = await openWeeklyBlock(goal.id);

    expect(view.checkpoint).toMatchObject({ call: false, kind: "weekly", mock: false });
    expect(readBlockPayload(row).checkpoint).not.toHaveProperty("call");

    await expect(
      startStudyBlock({ blockId: row.id, input: {}, sessionId: row.sessionId }),
    ).resolves.not.toMatchObject({ status: "plusRequired" });
  });

  it("stays the week's questions for a goal that isn't a language", async () => {
    const user = await userFixture();
    const { goal, plan, skills } = await sessionGoalFixture({ userId: user.id });

    const [weekly] = await Promise.all([
      checkpointItemFixture({ kind: "checkpoint", planId: plan.id, position: 100 }),
      attemptFixture({ answeredAt: daysAgo(1), skillId: skills[0]?.id, userId: user.id }),
      plusFixture(user.id),
    ]);

    mockSession(user.id);
    const { row, view } = await openWeeklyBlock(goal.id);

    expect(view.checkpoint).toMatchObject({ call: false, kind: "weekly" });
    expect(readBlockPayload(row)).toMatchObject({ planItemId: weekly.id });
    expect(readBlockPayload(row).checkpoint).not.toHaveProperty("call");
  });

  it("turns a pending weekly call into the week's questions once Plus lapses", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: true, speaking: 1 });
    const { row } = await openWeeklyBlock(goal.id);

    expect(readBlockPayload(row).checkpoint).toMatchObject({ call: true });

    await bankQuestions(readBlockPayload(row).skillIds);
    await cancelPlus(user.id);

    const preview = await getTodayView({ goalId: goal.id, timeZone: "UTC" });

    if (preview.status !== "ready") {
      throw new Error("Expected Today");
    }

    expect(
      preview.today.session.blocks.find((block) => block.planItemId === weekly.id)?.checkpoint,
    ).toMatchObject({ call: false, kind: "weekly" });

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: row.id } }),
    ).resolves.toStrictEqual(row);

    const { row: reopened, view } = await openWeeklyBlock(goal.id);

    expect(reopened.id).toBe(row.id);
    expect(view.checkpoint).toMatchObject({ call: false, kind: "weekly" });
    expect(readBlockPayload(reopened).checkpoint).not.toHaveProperty("call");

    await expect(getChallenge({ input: {}, planItemId: weekly.id })).resolves.toMatchObject({
      challenge: { call: null, kind: "weekly", locked: false },
      status: "ready",
    });

    await expect(
      startStudyBlock({ blockId: row.id, input: {}, sessionId: row.sessionId }),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("skips and restores the week's questions offered in place of a lapsed weekly call", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: true, speaking: 1 });
    const { row } = await openWeeklyBlock(goal.id);

    await bankQuestions(readBlockPayload(row).skillIds);
    await cancelPlus(user.id);

    const read = () => readTodayWeekly({ goalId: goal.id, planItemId: weekly.id });
    const { block } = await read();

    expect(block).toMatchObject({ checkpoint: { call: false }, skip: "offer" });

    if (!block) {
      throw new Error("Expected the week's questions");
    }

    const target = {
      goalId: goal.id,
      kind: "ref" as const,
      ref: toDayBlockRef(block),
      shownDate: SESSION_NOW.toISOString().slice(0, 10),
    };

    await expect(
      setStudyBlockSkipped({ skipRevision: null, skipped: true, target, timeZone: "UTC" }),
    ).resolves.toMatchObject({ sessionId: row.sessionId, status: "applied" });

    const { block: skipped } = await read();

    expect(skipped).toMatchObject({
      checkpoint: { call: false },
      id: row.id,
      skip: "putBack",
      status: "skipped",
    });

    await expect(
      setStudyBlockSkipped({
        skipRevision: skipped?.skipRevision ?? null,
        skipped: false,
        target: { blockId: row.id, goalId: goal.id, kind: "block", shownDate: target.shownDate },
        timeZone: "UTC",
      }),
    ).resolves.toMatchObject({ sessionId: row.sessionId, status: "applied" });

    await expect(read()).resolves.toMatchObject({
      block: { checkpoint: { call: false }, skip: "offer", status: "pending" },
    });
  });

  it("keeps the week's questions when asked to skip a locked call by ID", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: true, speaking: 1 });
    const { row } = await openWeeklyBlock(goal.id);

    await bankQuestions(readBlockPayload(row).skillIds);
    await cancelPlus(user.id);

    const read = () => readTodayWeekly({ goalId: goal.id, planItemId: weekly.id });
    const before = await read();

    expect(before.block).toMatchObject({ checkpoint: { call: false }, skip: "offer" });

    await expect(
      setStudyBlockSkipped({
        skipRevision: null,
        skipped: true,
        target: { blockId: row.id, kind: "block" },
        timeZone: "UTC",
      }),
    ).resolves.toStrictEqual({ status: "changed" });

    await expect(read()).resolves.toStrictEqual(before);

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: row.id } }),
    ).resolves.toStrictEqual(row);
  });

  it("keeps a started weekly call on Today and its screen once Plus lapses", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: true, speaking: 1 });
    const { row } = await openWeeklyBlock(goal.id);
    const conversationId = await startWeeklyCall(row.id);

    await cancelPlus(user.id);

    await expect(openLanguageCheckpointCall(row.id)).resolves.toStrictEqual({
      conversationId,
      status: "ready",
    });

    await expect(
      startLanguageConversation({ blockId: row.id, kind: "checkpoint" }),
    ).resolves.toMatchObject({ conversationId, status: "ready" });

    const { block } = await readTodayWeekly({ goalId: goal.id, planItemId: weekly.id });

    expect(block).toMatchObject({ checkpoint: { call: true }, id: row.id, status: "active" });

    await expect(getChallenge({ input: {}, planItemId: weekly.id })).resolves.toMatchObject({
      challenge: { blockId: row.id, call: { level: "A2" }, locked: false },
      status: "ready",
    });
  });

  it("turns a pending weekly call into questions on its planned skills when nothing was answered this week", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: true, speaking: 1 });
    await prisma.attempt.deleteMany({ where: { userId: user.id } });
    const { row } = await openWeeklyBlock(goal.id);

    await bankQuestions(readBlockPayload(row).skillIds);
    await cancelPlus(user.id);

    const preview = await readTodayWeekly({ goalId: goal.id, planItemId: weekly.id });

    expect(preview.block).toMatchObject({ checkpoint: { call: false, kind: "weekly" } });

    const { row: reopened, view } = await openWeeklyBlock(goal.id);

    expect(reopened.id).toBe(row.id);
    expect(view.checkpoint).toMatchObject({ call: false, kind: "weekly" });

    expect(readBlockPayload(reopened)).toMatchObject({
      checkpoint: { kind: "weekly", mock: false },
      planItemId: weekly.id,
      skillIds: readBlockPayload(row).skillIds,
    });

    expect(readBlockPayload(reopened).checkpoint).not.toHaveProperty("call");

    await expect(
      startStudyBlock({ blockId: row.id, input: {}, sessionId: row.sessionId }),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("gives a pending weekly call's time to lessons once Plus lapses when its skills have too few questions for a quiz", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: true, speaking: 1 });
    const { row } = await openWeeklyBlock(goal.id);

    await cancelPlus(user.id);

    const today = await getTodayStudySession({ goalId: goal.id });

    if (today.status !== "ready") {
      throw new Error(`Expected today's session, got ${today.status}`);
    }

    expect(today.session.blocks.some((block) => block.planItemId === weekly.id)).toBe(false);

    expect(today.session.blocks).toContainEqual(
      expect.objectContaining({ kind: "learn", status: "pending" }),
    );

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: row.id } }),
    ).resolves.toMatchObject({
      payload: expect.objectContaining({ checkpoint: expect.objectContaining({ call: true }) }),
      status: "pending",
    });

    await expect(
      startStudyBlock({ blockId: row.id, input: {}, sessionId: row.sessionId }),
    ).resolves.toStrictEqual({ status: "plusRequired" });

    const { card } = await readTodayWeekly({ goalId: goal.id, planItemId: weekly.id });

    expect(card).toMatchObject({ access: "plusRequired", call: true, planItemId: weekly.id });

    await expect(getWeeklyChallenge({ goalId: goal.id, timeZone: "UTC" })).resolves.toMatchObject({
      challenge: { access: "plusRequired", call: true, planItemId: weekly.id },
      status: "ready",
    });

    await expect(getChallenge({ input: {}, planItemId: weekly.id })).resolves.toMatchObject({
      challenge: { blockId: row.id, call: { level: "A2" }, locked: true },
      status: "ready",
    });

    await expect(startChallenge({ input: {}, planItemId: weekly.id })).resolves.toStrictEqual({
      status: "plusRequired",
    });
  });

  it("keeps a saved quiz a quiz when the learner upgrades mid-day", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: false, speaking: 1 });
    await openWeeklyBlock(goal.id);
    await plusFixture(user.id);

    await expect(getWeeklyChallenge({ goalId: goal.id, timeZone: "UTC" })).resolves.toMatchObject({
      challenge: { call: false, planItemId: weekly.id },
      status: "ready",
    });

    const { card } = await readTodayWeekly({ goalId: goal.id, planItemId: weekly.id });

    expect(card).toMatchObject({ call: false, planItemId: weekly.id });

    await expect(getChallenge({ input: {}, planItemId: weekly.id })).resolves.toMatchObject({
      challenge: { call: null },
      status: "ready",
    });
  });

  it("keeps a finished call a call after Plus lapses", async () => {
    const { goal, user, weekly } = await weeklyLanguageFixture({ plus: true, speaking: 1 });
    const { row } = await openWeeklyBlock(goal.id);
    const conversationId = await startWeeklyCall(row.id);
    vi.setSystemTime(new Date(Date.now() + 120_000));

    await completeLanguageConversation({
      conversationId,
      input: testCallCompletionInput(conversationId, {
        spokenSeconds: 90,
        turns: [],
        usedHelp: false,
      }),
      runs: reviewRunsInline,
    });

    await cancelPlus(user.id);

    await expect(getChallenge({ input: {}, planItemId: weekly.id })).resolves.toMatchObject({
      challenge: { blockId: row.id, call: { level: "A2" } },
      status: "ready",
    });
  });
});
