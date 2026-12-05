import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, suggestedGoalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { memoryInsightFixture } from "@zoonk/testing/fixtures/memory";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import {
  learnerSourceFixture,
  sourceChangeNoticeFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { learnerGoalFixture } from "../../learner/_test-utils/learner-goal";
import { placementItemBank } from "../../learner/_test-utils/placement-tap-items";
import { answerPlacementQuestion } from "../../learner/placement/answer-placement-question";
import { finishGoalPlacement } from "../../learner/placement/finish-goal-placement";
import { startPlacementSitting } from "../../learner/placement/start-placement-sitting";
import { decidePlanChange } from "../../plans/decide-plan-change";
import { openTodayView } from "../../sessions/_test-utils/open-today-view";
import {
  SESSION_NOW,
  SESSION_TODAY,
  checkpointItemFixture,
  daysAgo,
  dueSkillFixture,
  sessionGoalFixture,
} from "../../sessions/_test-utils/session-goal";
import { getTodayView } from "./get-today-view";

const DAYS_TO_EXAM = 32;

async function setup() {
  const user = await userFixture();

  const fixture = await sessionGoalFixture({
    goal: {
      kind: "exam",
      targetDate: new Date(SESSION_TODAY.getTime() + DAYS_TO_EXAM * MS_PER_DAY),
      title: "ENEM 2026",
    },
    userId: user.id,
  });

  const [mock] = await Promise.all([
    checkpointItemFixture({
      kind: "mock",
      planId: fixture.plan.id,
      position: fixture.planItems.length,
      scheduledFor: new Date(SESSION_TODAY.getTime() + 4 * MS_PER_DAY),
    }),
    learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id }),
  ]);

  mockSession(user.id);
  return { ...fixture, mock, user };
}

async function readReadyToday() {
  const result = await getTodayView({});
  return result.status === "ready" ? result.today : null;
}

describe(getTodayView, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps a due review shown before Start through placement and Undo", async () => {
    const user = await userFixture();

    const { goal, skills } = await learnerGoalFixture({
      challengesDone: true,
      itemsPerSkill: 0,
      phases: [2],
      userId: user.id,
    });

    const [skill] = skills;

    if (!skill) {
      throw new Error("Expected a topic");
    }

    const [memory, bank] = await Promise.all([
      dueSkillFixture({ skillId: skill.id, userId: user.id }),
      placementItemBank(skills.map((topic) => topic.id)),
    ]);

    const answers = new Map(bank.flat().map(({ answer, item }) => [item.id, answer]));
    mockSession(user.id);

    const shown = {
      status: "ready",
      today: {
        session: { blocks: expect.arrayContaining([expect.objectContaining({ kind: "review" })]) },
      },
    };

    await expect(getTodayView({ goalId: goal.id })).resolves.toMatchObject(shown);

    const started = await startPlacementSitting({ goalId: goal.id, input: { length: "quick" } });

    if (started.status !== "ready" || !started.placement.attempt || !started.placement.next) {
      throw new Error("Expected a Quick question");
    }

    const { id: attemptId } = started.placement.attempt;

    const send = async (itemId: string): Promise<void> => {
      const answer = answers.get(itemId);

      if (!answer) {
        throw new Error("Expected a question from the test bank");
      }

      const next = await answerPlacementQuestion({
        goalId: goal.id,
        input: { answer, attemptId, durationMs: 1000, itemId },
      });

      expect(next).toMatchObject({ isCorrect: true, status: "ready" });

      if (next.status === "ready" && next.placement.next) {
        await send(next.placement.next.itemId);
      }
    };

    await send(started.placement.next.itemId);
    const finished = await finishGoalPlacement({ goalId: goal.id, input: { attemptId } });

    expect(finished).toMatchObject({ completion: { lessonsSkipped: 1 }, status: "ready" });

    if (finished.status !== "ready" || !finished.completion.changeId) {
      throw new Error("Expected a skip that can be undone");
    }

    await expect(getTodayView({ goalId: goal.id })).resolves.toMatchObject(shown);

    await expect(
      decidePlanChange({
        changeId: finished.completion.changeId,
        goalId: goal.id,
        input: { status: "undone" },
      }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(getTodayView({ goalId: goal.id })).resolves.toMatchObject(shown);

    await expect(
      prisma.learnerSkill.findUnique({ where: { id: memory.id } }),
    ).resolves.toMatchObject({ due: memory.due, lastReviewedAt: memory.lastReviewedAt });

    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(0);
  });

  it("refuses a visitor without a session", async () => {
    mockSession(null);

    await expect(getTodayView({})).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it("asks a learner without a goal to start one", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await expect(getTodayView({})).resolves.toStrictEqual({
      status: "noGoal",
      suggestedGoal: null,
      userId: user.id,
    });
  });

  it("offers a learner without a goal their most recent course still waiting for an answer", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const [newest] = await Promise.all([
      suggestedGoalFixture({ lastActiveAt: daysAgo(1), title: "Physics", userId: user.id }),
      suggestedGoalFixture({ lastActiveAt: daysAgo(5), title: "Chemistry", userId: user.id }),
      suggestedGoalFixture({
        lastActiveAt: SESSION_NOW,
        status: "dismissed",
        title: "Biology",
        userId: user.id,
      }),
    ]);

    await expect(getTodayView({})).resolves.toStrictEqual({
      status: "noGoal",
      suggestedGoal: { courseId: null, id: newest.id, status: "pending", title: "Physics" },
      userId: user.id,
    });
  });

  it("keeps a delayed Today response bound to its original viewer after an account switch", async () => {
    const first = await setup();
    const firstToday = await readReadyToday();
    const delivery = Promise.withResolvers<boolean>();
    // Delay delivery after the authenticated read to test cross-account response retention.
    const pendingFirst = delivery.promise.then(() => firstToday);

    const second = await setup();
    const secondToday = await readReadyToday();
    delivery.resolve(true);
    const delayedFirst = await pendingFirst;

    expect(delayedFirst).toMatchObject({
      goal: { id: first.goal.id },
      session: { goalId: first.goal.id },
      userId: first.user.id,
    });

    expect(secondToday).toMatchObject({
      goal: { id: second.goal.id },
      session: { goalId: second.goal.id },
      userId: second.user.id,
    });

    expect(first.user.id).not.toBe(second.user.id);
    expect(delayedFirst?.session.status).toBe("unstarted");
    expect(secondToday?.session.status).toBe("unstarted");
    expect(delayedFirst?.session).not.toHaveProperty("id");
    expect(secondToday?.session).not.toHaveProperty("id");

    expect(delayedFirst?.session.blocks.map((block) => block.lessonId)).not.toStrictEqual(
      secondToday?.session.blocks.map((block) => block.lessonId),
    );

    expect(delayedFirst?.session.missions).toStrictEqual(firstToday?.session.missions);
  });

  it("shows the active goal's countdown, status and today's session", async () => {
    const { goal, lessons, mock } = await setup();
    const result = await getTodayView({});

    if (result.status !== "ready") {
      throw new Error(`Expected Today, got ${result.status}`);
    }

    const { today } = result;

    expect(today.goal).toStrictEqual({
      dateEstimated: false,
      daysLeft: DAYS_TO_EXAM,
      displayName: "ENEM 2026",
      examDocument: "notice",
      id: goal.id,
      kind: "exam",
      targetDate: goal.targetDate,
      title: "ENEM 2026",
    });

    expect(today.session).toMatchObject({ goalId: goal.id, state: "underway" });
    expect(Object.values(today.lessonStatus)).toContain("notStarted");
    expect(today.session.blocks.map((block) => block.lessonId)).toContain(lessons[0]?.id);

    expect(today.progress).toMatchObject({
      measure: "preparation",
      status: { kind: "onTrack" },
      weekGain: 0,
    });

    expect(today.studiedToday).toBe(false);

    expect(today.weeklyChallenge).toMatchObject({
      date: new Date(SESSION_TODAY.getTime() + 4 * MS_PER_DAY),
      kind: "mock",
      planItemId: mock.id,
      title: "Test mock",
    });
  });

  it("says where each lesson plays: the player once it's written, the session screen before", async () => {
    const { lessons } = await setup();
    const [written, unwritten] = lessons;

    if (!written || !unwritten) {
      throw new Error("Expected two lessons");
    }

    await prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: written.id } });

    const today = await readReadyToday();
    const screens = new Map(today?.session.blocks.map((block) => [block.lessonId, block.screen]));

    expect(screens.get(written.id)).toBe("lesson");
    expect(screens.get(unwritten.id)).toBe("session");
  });

  it("counts no days once the goal's date passed, and says it came with lessons left", async () => {
    const user = await userFixture();

    const fixture = await sessionGoalFixture({
      goal: { targetDate: new Date(SESSION_TODAY.getTime() - 2 * MS_PER_DAY) },
      userId: user.id,
    });

    await Promise.all([
      learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id }),
      prisma.planItem.updateMany({
        data: { scheduledFor: new Date(SESSION_TODAY.getTime() - 3 * MS_PER_DAY) },
        where: { planId: fixture.plan.id },
      }),
    ]);

    mockSession(user.id);

    const result = await getTodayView({});
    const today = result.status === "ready" ? result.today : null;

    expect(today?.goal.daysLeft).toBeNull();
    expect(today?.progress?.status).toMatchObject({ kind: "pastDate" });
  });

  it("measures a goal that isn't an exam by its plan's lessons studied or known", async () => {
    const user = await userFixture();
    const fixture = await sessionGoalFixture({ goal: { kind: "learn" }, userId: user.id });

    await Promise.all([
      learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id }),
      prisma.plan.update({
        data: {
          graph: {
            phases: [{ name: "Basics" }],
            skills: fixture.skills.map((skill) => ({
              lessons: 1,
              name: skill.name,
              phase: 0,
              skillId: skill.id,
            })),
          },
        },
        where: { id: fixture.plan.id },
      }),
      prisma.planItem.update({
        data: { completedAt: daysAgo(1), status: "done" },
        where: { id: fixture.planItems[0]?.id ?? "" },
      }),
    ]);

    mockSession(user.id);

    const result = await getTodayView({});
    const progress = result.status === "ready" ? result.today.progress : null;

    expect(progress).toMatchObject({
      lessons: { done: 1, total: 3 },
      measure: "lessons",
      value: 1 / 3,
    });
  });

  it("counts today's plan lessons still to do, each once", async () => {
    const user = await userFixture();
    const fixture = await sessionGoalFixture({ goal: { kind: "learn" }, userId: user.id });

    await learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id });
    mockSession(user.id);

    const { today } = await openTodayView({ goalId: fixture.goal.id });

    const lessonBlocks =
      today?.session.blocks.filter((block) => block.kind === "learn" && block.planItemId) ?? [];

    const planItemIds = [...new Set(lessonBlocks.map((block) => block.planItemId))];
    const [first] = lessonBlocks;

    expect(planItemIds.length).toBeGreaterThan(0);
    expect(today?.progress).toMatchObject({ lessons: { today: planItemIds.length } });

    const copied = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: first?.id } });

    await prisma.studySessionBlock.create({
      data: {
        kind: copied.kind,
        lessonId: copied.lessonId,
        payload: copied.payload ?? {},
        position: 99,
        sessionId: copied.sessionId,
      },
    });

    const withCopy = await readReadyToday();

    expect(withCopy?.progress).toMatchObject({ lessons: { today: planItemIds.length } });

    await prisma.planItem.update({
      data: { completedAt: new Date(), status: "done" },
      where: { id: first?.planItemId ?? "" },
    });

    const finishedElsewhere = await readReadyToday();

    expect(finishedElsewhere?.progress).toMatchObject({
      lessons: { today: planItemIds.length - 1 },
    });
  });

  it("says the learner studied today once today has study time, on any goal", async () => {
    const { user } = await setup();

    await dailyProgressFixtureMany([
      { date: daysAgo(1), timeSpentSeconds: 900, userId: user.id },
      { date: SESSION_TODAY, timeSpentSeconds: 300, userId: user.id },
    ]);

    const result = await getTodayView({});

    expect(result.status === "ready" && result.today.studiedToday).toBe(true);
  });

  it("carries the insight waiting for this goal", async () => {
    const { goal, user } = await setup();

    await learningProfileFixture({ memoryEnabled: true, userId: user.id });

    const insight = await memoryInsightFixture({
      createdAt: SESSION_NOW,
      goalId: goal.id,
      userId: user.id,
    });

    const result = await getTodayView({});

    expect(result.status === "ready" && result.today.insight).toMatchObject({
      id: insight.id,
      kind: "tip",
      message: insight.message,
    });
  });

  it("carries a suggested goal below the active goal's day", async () => {
    const { user } = await setup();
    const suggestion = await suggestedGoalFixture({ title: "Spanish", userId: user.id });
    const result = await getTodayView({});

    expect(result.status === "ready" && result.today.suggestedGoal).toStrictEqual({
      courseId: null,
      id: suggestion.id,
      status: "pending",
      title: "Spanish",
    });
  });

  it("carries what changed in the goal's sources and the document research asks for, and shows one", async () => {
    const { goal, user } = await setup();
    const source = await sourceFixture();

    await Promise.all([
      prisma.goal.update({
        data: { createdAt: daysAgo(2), researchUploadReason: "noOfficialSource" },
        where: { id: goal.id },
      }),
      learnerSourceFixture({
        goalId: goal.id,
        origin: "research",
        sourceId: source.id,
        userId: user.id,
      }),
    ]);

    await sourceChangeNoticeFixture({
      createdAt: daysAgo(1),
      message: "The notice moved the exam a week later.",
      sourceId: source.id,
    });

    await expect(readReadyToday()).resolves.toMatchObject({
      notice: "sourceChange",
      sourceChange: "The notice moved the exam a week later.",
      uploadRequest: {
        examDocument: "notice",
        goalId: goal.id,
        goalKind: "exam",
        reason: "noOfficialSource",
      },
    });
  });

  it("says nothing about a change to its sources without words", async () => {
    const { goal, user } = await setup();
    const source = await sourceFixture();

    await Promise.all([
      prisma.goal.update({ data: { createdAt: daysAgo(2) }, where: { id: goal.id } }),
      learnerSourceFixture({
        goalId: goal.id,
        origin: "research",
        sourceId: source.id,
        userId: user.id,
      }),
    ]);

    await sourceChangeNoticeFixture({ createdAt: daysAgo(1), message: "", sourceId: source.id });

    await expect(readReadyToday()).resolves.toMatchObject({ notice: null, sourceChange: null });
  });

  it("offers a language goal's words due to say again as its practice", async () => {
    const user = await userFixture();

    const { goal } = await sessionGoalFixture({
      goal: { kind: "language", targetLanguage: "en" },
      userId: user.id,
    });

    const organization = await aiOrganizationFixture();
    const word = await wordFixture({ organizationId: organization.id, targetLanguage: "en" });

    await Promise.all([
      learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
      pronunciationReviewFixture({ dueAt: daysAgo(1), userId: user.id, wordId: word.id }),
    ]);

    mockSession(user.id);

    await expect(readReadyToday()).resolves.toMatchObject({ notice: "practice" });
  });

  it("has no notice on an ordinary day", async () => {
    await setup();

    await expect(readReadyToday()).resolves.toMatchObject({
      notice: null,
      sourceChange: null,
      uploadRequest: null,
    });
  });

  it("opens the first active goal when none was picked yet", async () => {
    const user = await userFixture();
    const { goal } = await sessionGoalFixture({ userId: user.id });
    mockSession(user.id);

    const result = await getTodayView({});

    expect(result.status === "ready" && result.today.goal.id).toBe(goal.id);
  });

  it("reads another goal's Today when asked", async () => {
    const { user } = await setup();
    const other = await sessionGoalFixture({ goal: { title: "Other goal" }, userId: user.id });
    const result = await getTodayView({ goalId: other.goal.id });

    expect(result.status === "ready" && result.today.goal).toMatchObject({
      daysLeft: null,
      id: other.goal.id,
      title: "Other goal",
    });
  });

  it("waits for a plan that is still being built instead of fixing an empty day", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      displayName: "Quantum",
      title: "Quantum physics",
      userId: user.id,
    });

    await Promise.all([
      planFixture({ goalId: goal.id }),
      learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(getTodayView({})).resolves.toStrictEqual({
      goal: { displayName: "Quantum", id: goal.id, kind: "learn", title: "Quantum physics" },
      status: "preparing",
      userId: user.id,
    });

    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(0);
  });

  it("leads back to the questions a learner left mid-placement, though their plan was built", async () => {
    const { goal, user } = await setup();

    await prisma.goal.update({
      data: { details: { answered: ["target", "level"], level: "basic" } },
      where: { id: goal.id },
    });

    await expect(getTodayView({})).resolves.toStrictEqual({
      goal: { displayName: "ENEM 2026", id: goal.id, kind: "exam", title: "ENEM 2026" },
      status: "preparing",
      userId: user.id,
    });
  });

  it("has no day to plan for a paused goal", async () => {
    const { goal, user } = await setup();
    await prisma.goal.update({ data: { status: "paused" }, where: { id: goal.id } });

    await expect(getTodayView({})).resolves.toStrictEqual({
      status: "goalNotActive",
      userId: user.id,
    });
  });

  it("has no day to plan for a learner with only quick explanations", async () => {
    const user = await userFixture();

    const { goal } = await sessionGoalFixture({
      goal: { kind: "explain", title: "How a microwave works" },
      userId: user.id,
    });

    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
    mockSession(user.id);

    await expect(getTodayView({})).resolves.toStrictEqual({
      status: "noGoal",
      suggestedGoal: null,
      userId: user.id,
    });

    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(0);
  });

  it("keeps a quick explanation's day for a learner who also has a plan to study", async () => {
    const { user } = await setup();

    const explanation = await sessionGoalFixture({
      goal: { kind: "explain", title: "How a microwave works" },
      userId: user.id,
    });

    const result = await getTodayView({ goalId: explanation.goal.id });

    expect(result.status === "ready" && result.today.goal.id).toBe(explanation.goal.id);
  });

  it("never shows another learner's goal", async () => {
    const { goal } = await setup();
    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(getTodayView({ goalId: goal.id })).resolves.toStrictEqual({ status: "notFound" });
  });
});
