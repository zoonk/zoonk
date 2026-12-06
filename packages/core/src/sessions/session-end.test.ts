import { prisma } from "@zoonk/db";
import { certificateFixture } from "@zoonk/testing/fixtures/certificates";
import { layOutPlanFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { dailyProgressFixtureMany, userProgressFixture } from "@zoonk/testing/fixtures/progress";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_SECOND } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { withOneFreeConnection } from "../_test-utils/one-free-connection";
import { markCertificateShown } from "../certificates/mark-certificate-shown";
import { getTodayView } from "../view-models/today/get-today-view";
import { getTodayStudySession } from "./_test-utils/open-today";
import {
  SESSION_NOW,
  SESSION_TODAY,
  dueSkillFixture,
  sessionGoalFixture,
} from "./_test-utils/session-goal";
import { keepBlockStory } from "./_utils/completion-story";
import { addExtraStudyBlock } from "./add-extra-study-block";
import { finishStudyBlock } from "./finish-study-block";
import { getStudyBlockStory } from "./get-study-block-story";
import { getStudySession } from "./get-study-session";
import { getStudySessionSummary } from "./get-study-session-summary";
import { scoreLessonAnswers } from "./score-lesson-answers";
import { startStudyBlock } from "./start-study-block";
import { stopStudySession } from "./stop-study-session";

const daysFromToday = (days: number) => new Date(SESSION_TODAY.getTime() + days * MS_PER_DAY);

async function setup() {
  const user = await userFixture();
  const fixture = await sessionGoalFixture({ challengesDone: true, lessons: 3, userId: user.id });

  await userProgressFixture({ currentEnergy: 40, totalBrainPower: 2480n, userId: user.id });
  mockSession(user.id);

  const result = await getTodayStudySession({ goalId: fixture.goal.id });

  if (result.status !== "ready") {
    throw new Error("Expected today's session");
  }

  return { ...fixture, session: result.session, user };
}

describe("ending a session", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    { extraSeconds: 0, linkedSeconds: [35], minutes: 1 },
    { extraSeconds: 50, linkedSeconds: [35, 40], minutes: 2 },
  ])(
    "shares Today's $minutes min with the summary after a skip",
    async ({ extraSeconds, linkedSeconds, minutes }) => {
      const user = await userFixture();
      const { goal } = await sessionGoalFixture({ challengesDone: true, userId: user.id });

      const session = await studySessionFixture({
        endedAt: SESSION_NOW,
        goalId: goal.id,
        localDate: SESSION_TODAY,
        status: "completed",
        userId: user.id,
      });

      await Promise.all([
        ...linkedSeconds.map((seconds, position) =>
          studySessionBlockFixture({
            completedAt: SESSION_NOW,
            position,
            sessionId: session.id,
            startedAt: new Date(SESSION_NOW.getTime() - seconds * MS_PER_SECOND),
            status: "completed",
          }),
        ),
        studySessionBlockFixture({
          payload: { skippedAt: SESSION_NOW.toISOString() },
          position: linkedSeconds.length,
          sessionId: session.id,
          status: "skipped",
        }),
        ...linkedSeconds.map((seconds) =>
          learningEventFixture({
            contentIds: { studySessionId: session.id },
            goalId: goal.id,
            seconds,
            userId: user.id,
          }),
        ),
        learningEventFixture({ goalId: goal.id, seconds: extraSeconds, userId: user.id }),
        learningEventFixture({
          contentIds: { studySessionId: session.id },
          goalId: goal.id,
          kind: "session",
          seconds: linkedSeconds.reduce((sum, seconds) => sum + seconds, 0),
          userId: user.id,
        }),
      ]);

      mockSession(user.id);

      const [today, end] = await Promise.all([
        getTodayView({ goalId: goal.id }),
        getStudySessionSummary({ input: {}, sessionId: session.id }),
      ]);

      expect(
        today.status === "ready" && today.today.session.week.days.find((day) => day.isToday),
      ).toMatchObject({ completed: linkedSeconds.length, minutes, total: linkedSeconds.length });

      expect(end).toMatchObject({ status: "ready", summary: { minutes } });
    },
  );

  it("stops for today: what was done counts, the rest waits on Today, and the summary says so far", async () => {
    const { lessons, session, user } = await setup();
    const [first, second] = session.blocks;

    await expect(
      startStudyBlock({ blockId: first?.id ?? "", input: {}, sessionId: session.id }),
    ).resolves.toMatchObject({ status: "ready" });

    await Promise.all([
      prisma.studySession.update({
        data: {
          missions: {
            picks: [{ anchor: { blockKind: "learn" }, kind: "somethingNew", total: 1 }],
            version: 1,
          },
        },
        where: { id: session.id },
      }),
      learningEventFixture({
        brainPower: 40,
        contentIds: { lessonId: lessons[0]?.id ?? "", studySessionId: session.id },
        endedAt: new Date(),
        goalId: session.goalId,
        seconds: 125,
        userId: user.id,
      }),
      learningEventFixture({
        contentIds: { lessonId: lessons[2]?.id ?? "" },
        endedAt: new Date(),
        seconds: 600,
        userId: user.id,
      }),
    ]);

    await prisma.userProgress.update({
      data: { totalBrainPower: { increment: 40 } },
      where: { userId: user.id },
    });

    const stopped = await stopStudySession({ input: {}, sessionId: session.id });

    if (stopped.status !== "ready") {
      throw new Error("Expected a summary");
    }

    const stored = await prisma.studySession.findUniqueOrThrow({
      include: { blocks: { orderBy: { position: "asc" } } },
      where: { id: session.id },
    });

    expect(stored.status).toBe("active");

    expect(stored.blocks.map((block) => block.status)).toStrictEqual([
      "completed",
      "pending",
      "pending",
    ]);

    expect(stopped.summary).toMatchObject({
      belt: { after: { color: "yellow" }, before: { color: "white" }, colorChanged: true },
      brainPower: 90,
      capsulesSealed: [{ lessonId: lessons[0]?.id, title: "Lesson 1" }],
      extraTime: { available: false, reason: "sessionNotFinished" },
      finished: false,
      fullMeal: true,
      minutes: 2,
      status: "active",
      tomorrow: { title: "Lesson 2" },
    });

    await expect(
      prisma.learningEvent.findFirst({ where: { kind: "session", userId: user.id } }),
    ).resolves.toMatchObject({ endedAt: null });

    const today = await getTodayStudySession({ goalId: session.goalId ?? "" });

    expect(today.status === "ready" && today.session.nextBlockId).toBe(second?.id);

    await expect(
      startStudyBlock({ blockId: second?.id ?? "", input: {}, sessionId: session.id }),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("says how a goal without an exam moved in its plan's lessons, from the session's start", async () => {
    const user = await userFixture();
    const fixture = await sessionGoalFixture({ challengesDone: true, lessons: 3, userId: user.id });

    await prisma.plan.update({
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
    });

    mockSession(user.id);
    const today = await getTodayStudySession({ goalId: fixture.goal.id });
    const first = today.status === "ready" ? today.session.blocks[0] : undefined;
    const sessionId = today.status === "ready" ? today.session.id : "";

    await startStudyBlock({ blockId: first?.id ?? "", input: {}, sessionId });

    await prisma.planItem.update({
      data: { completedAt: new Date(), status: "done" },
      where: { id: fixture.planItems[0]?.id ?? "" },
    });

    const stopped = await stopStudySession({ input: {}, sessionId });

    expect(stopped.status === "ready" && stopped.summary.progress).toStrictEqual({
      after: 1 / 3,
      before: 0,
    });
  });

  it("says when each finished lesson comes back, from its plan's skills or else its own", async () => {
    const { lessons, planItems, session, skills, user } = await setup();
    const survivor = await skillFixture({ name: "Survivor" });
    const alias = await skillFixture({ mergedIntoId: survivor.id, name: "Alias" });

    await Promise.all([
      prisma.planItem.update({ data: { skillId: alias.id }, where: { id: planItems[0]?.id } }),
      prisma.planItem.update({ data: { skillId: null }, where: { id: planItems[1]?.id } }),
      prisma.studySessionBlock.updateMany({
        data: { completedAt: new Date(), status: "completed" },
        where: { sessionId: session.id },
      }),
      dueSkillFixture({ due: daysFromToday(1), skillId: skills[0]?.id ?? "", userId: user.id }),
      dueSkillFixture({ due: daysFromToday(3), skillId: survivor.id, userId: user.id }),
      dueSkillFixture({ due: daysFromToday(5), skillId: skills[1]?.id ?? "", userId: user.id }),
    ]);

    const summary = await getStudySessionSummary({ input: {}, sessionId: session.id });

    expect(summary.status === "ready" && summary.summary.capsulesSealed).toStrictEqual([
      { lessonId: lessons[0]?.id, opensOn: daysFromToday(3), title: "Lesson 1" },
      { lessonId: lessons[1]?.id, opensOn: daysFromToday(5), title: "Lesson 2" },
      { lessonId: lessons[2]?.id, opensOn: null, title: "Lesson 3" },
    ]);
  });

  it("keeps the summary as the session ended, counts the day it was finished and owes what follows once", async () => {
    const user = await userFixture();
    const targetDate = new Date(SESSION_TODAY.getTime() + 3 * MS_PER_DAY);

    const { goal, lessons, plan, skills } = await sessionGoalFixture({
      challengesDone: true,
      goal: { dailyMinutes: 45, kind: "exam", targetDate },
      lessons: 2,
      userId: user.id,
    });

    await Promise.all([
      layOutPlanFixture(plan.id),
      userProgressFixture({ currentEnergy: 40, totalBrainPower: 2480n, userId: user.id }),
      dueSkillFixture({
        due: new Date(SESSION_NOW.getTime() + 10 * MS_PER_DAY),
        skillId: skills[0]?.id ?? "",
        userId: user.id,
      }),
    ]);

    mockSession(user.id);
    const today = await getTodayStudySession({ goalId: goal.id });

    if (today.status !== "ready") {
      throw new Error("Expected today's session");
    }

    const [first, ...rest] = today.session.blocks;

    expect(first?.kind).toBe("learn");

    await Promise.all([
      prisma.studySessionBlock.updateMany({
        data: { status: "skipped" },
        where: { id: { in: rest.map((block) => block.id) } },
      }),
      prisma.studySessionBlock.update({
        data: { estimatedMinutes: 8 },
        where: { id: first?.id ?? "" },
      }),
    ]);

    await startStudyBlock({ blockId: first?.id ?? "", input: {}, sessionId: today.session.id });

    await Promise.all([
      learningEventFixture({
        brainPower: 40,
        contentIds: { lessonId: lessons[0]?.id ?? "", studySessionId: today.session.id },
        endedAt: new Date(),
        goalId: goal.id,
        seconds: 170,
        userId: user.id,
      }),
      dailyProgressFixtureMany([{ date: SESSION_TODAY, timeSpentSeconds: 170, userId: user.id }]),
    ]);

    const finished = await finishStudyBlock({
      blockId: first?.id ?? "",
      input: {},
      sessionId: today.session.id,
    });

    expect(finished).toMatchObject({ completion: { sessionCompleted: true }, status: "ready" });

    const ended = await getStudySessionSummary({ input: {}, sessionId: today.session.id });

    await Promise.all([
      prisma.userProgress.update({
        data: { currentEnergy: 90, totalBrainPower: { increment: 5000 } },
        where: { userId: user.id },
      }),
      prisma.learnerSkill.updateMany({ data: { state: "mastered" }, where: { userId: user.id } }),
    ]);

    const later = await getStudySessionSummary({ input: {}, sessionId: today.session.id });

    expect(ended.status === "ready" && ended.summary.belt).toBeTruthy();

    expect(ended.status === "ready" && ended.summary.progress).toStrictEqual({
      after: null,
      before: null,
    });

    expect(later).toStrictEqual(ended);

    expect(ended.status === "ready" && ended.summary.minutes).toBe(2);

    await expect(
      prisma.learningEvent.findFirst({ where: { kind: "session", userId: user.id } }),
    ).resolves.toMatchObject({ seconds: 170 });

    const view = await getTodayStudySession({ goalId: goal.id });

    expect(
      view.status === "ready" && view.session.week.days.find((day) => day.isToday),
    ).toMatchObject({ hitGoal: true, minutes: 2 });

    const owed = await prisma.followUp.findMany({
      orderBy: { kind: "asc" },
      where: { userId: user.id },
    });

    expect(owed.map((row) => [row.kind, row.key])).toStrictEqual([
      ["prepareSession", today.session.id],
      ["rememberSession", today.session.id],
      ["checkDailyInsight", "2026-09-30"],
      ["settleSessionDay", first?.id],
      ["refreshStudyDay", today.session.id],
      ["settleSessionPlan", today.session.id],
    ]);

    vi.setSystemTime(SESSION_NOW.getTime() + 60_000);
    await finishStudyBlock({ blockId: first?.id ?? "", input: {}, sessionId: today.session.id });

    await expect(
      prisma.followUp.findMany({ orderBy: { kind: "asc" }, where: { userId: user.id } }),
    ).resolves.toStrictEqual(owed);
  });

  it("stores the earned certificate's sheet and reads it after acknowledgment", async () => {
    const { session, user } = await setup();
    const certificate = await certificateFixture({ userId: user.id });

    const block = await studySessionBlockFixture({
      completedAt: new Date(),
      kind: "learn",
      payload: {
        storyFacts: {
          brainPower: { after: 15, before: 0 },
          certificateCodes: [certificate.code],
          energy: { after: 1, before: 0 },
          opening: {
            brainPower: 15,
            correct: 1,
            id: "done",
            kind: "done",
            netScore: null,
            seconds: 40,
            taskKind: "learn",
            total: 1,
          },
        },
      },
      sessionId: session.id,
      status: "completed",
    });

    const { story } = await keepBlockStory({ blockId: block.id, userId: user.id });
    const earned = story?.beats.find(({ kind }) => kind === "certificate");

    expect(earned).toMatchObject({
      certificate: {
        code: certificate.code,
        title: certificate.title,
        topics: ["Light and matter"],
      },
      code: certificate.code,
    });

    await expect(
      prisma.studySessionBlock.findUnique({ where: { id: block.id } }),
    ).resolves.toMatchObject({ payload: { story } });

    await markCertificateShown(certificate.code);
    await prisma.user.update({ data: { name: "Ana Silva" }, where: { id: user.id } });

    await expect(
      getStudyBlockStory({ blockId: block.id, sessionId: session.id }),
    ).resolves.toMatchObject({
      status: "ready",
      story: {
        beats: [
          { kind: "done" },
          {
            certificate: {
              code: certificate.code,
              recipientName: "Ana Silva",
              shownAt: expect.any(String),
              title: certificate.title,
              topics: ["Light and matter"],
            },
            code: certificate.code,
            id: earned?.id,
            kind: "certificate",
            shownAt: expect.any(String),
          },
        ],
      },
    });
  });

  it("brings back a certificate whose moment was lost, until the learner closes it", async () => {
    const { session, user } = await setup();
    const certificate = await certificateFixture({ userId: user.id });
    const before = await getStudySessionSummary({ input: {}, sessionId: session.id });

    await markCertificateShown(certificate.code);
    const after = await getStudySessionSummary({ input: {}, sessionId: session.id });

    expect(before).toMatchObject({ summary: { certificates: [{ code: certificate.code }] } });
    expect(after).toMatchObject({ summary: { certificates: [] } });
  });

  it("owes the session's preparation when a block starts, and nothing again when it resumes", async () => {
    const { session, user } = await setup();
    const [first] = session.blocks;
    const start = { blockId: first?.id ?? "", input: {}, sessionId: session.id };

    await startStudyBlock(start);
    const owed = await prisma.followUp.findMany({ where: { userId: user.id } });

    expect(owed).toMatchObject([
      { input: { sessionId: session.id }, key: session.id, kind: "prepareSession" },
    ]);

    vi.setSystemTime(SESSION_NOW.getTime() + 60_000);
    await startStudyBlock(start);

    await expect(prisma.followUp.findMany({ where: { userId: user.id } })).resolves.toStrictEqual(
      owed,
    );
  });

  it("owes memory's reading of the session once, however often the learner stops", async () => {
    const { goal, session, user } = await setup();

    await Promise.all([
      stopStudySession({ input: {}, sessionId: session.id }),
      stopStudySession({ input: {}, sessionId: session.id }),
    ]);

    const owed = await prisma.followUp.findMany({
      orderBy: { kind: "asc" },
      where: { userId: user.id },
    });

    vi.setSystemTime(SESSION_NOW.getTime() + 60_000);
    await stopStudySession({ input: {}, sessionId: session.id });

    await expect(
      prisma.studySession.findUniqueOrThrow({ where: { id: session.id } }),
    ).resolves.toMatchObject({ endedAt: null, stoppedAt: expect.any(Date) });

    const end = { endedAt: SESSION_NOW.toISOString(), goalId: goal.id, timeZone: "UTC" };

    expect(owed.map(({ input, key, kind }) => ({ input, key, kind }))).toStrictEqual([
      { input: { sessionId: session.id }, key: session.id, kind: "prepareSession" },
      { input: { ...end, sessionId: session.id }, key: session.id, kind: "rememberSession" },
      { input: { ...end, date: "2026-09-30" }, key: "2026-09-30", kind: "checkDailyInsight" },
      {
        input: { goalId: goal.id, sessionId: session.id, timeZone: "UTC" },
        key: session.id,
        kind: "settleSessionPlan",
      },
    ]);

    await expect(
      prisma.followUp.findMany({ orderBy: { kind: "asc" }, where: { userId: user.id } }),
    ).resolves.toStrictEqual(owed);
  });

  it("keeps learning with the plan's next lessons after the day's session, as often as asked", async () => {
    const { lessons, session } = await setup();

    await expect(addExtraStudyBlock({ input: {}, sessionId: session.id })).resolves.toStrictEqual({
      reason: "sessionNotFinished",
      status: "unavailable",
    });

    await stopStudySession({ input: {}, sessionId: session.id });

    await expect(addExtraStudyBlock({ input: {}, sessionId: session.id })).resolves.toStrictEqual({
      reason: "sessionNotFinished",
      status: "unavailable",
    });

    const skipAll = () =>
      prisma.studySessionBlock.updateMany({
        data: { status: "skipped" },
        where: { sessionId: session.id },
      });

    await skipAll();

    await expect(addExtraStudyBlock({ input: {}, sessionId: session.id })).resolves.toMatchObject({
      block: { extra: true, kind: "learn", lessonId: lessons[0]?.id, status: "pending" },
      status: "ready",
    });

    const added = await prisma.studySessionBlock.findMany({
      orderBy: { position: "asc" },
      where: { position: { gte: session.blocks.length }, sessionId: session.id },
    });

    expect(added.map((block) => block.lessonId)).toStrictEqual(
      lessons.slice(0, added.length).map((lesson) => lesson.id),
    );

    expect(added.length).toBeGreaterThan(1);

    await skipAll();

    await expect(addExtraStudyBlock({ input: {}, sessionId: session.id })).resolves.toMatchObject({
      block: { kind: "learn" },
      status: "ready",
    });

    await skipAll();

    await expect(addExtraStudyBlock({ input: {}, sessionId: session.id })).resolves.toMatchObject({
      block: { kind: "learn" },
      status: "ready",
    });
  });

  it("adds the plan's next lesson while other requests hold every database connection but one", async () => {
    const { lessons, session } = await setup();

    await prisma.studySessionBlock.updateMany({
      data: { status: "skipped" },
      where: { sessionId: session.id },
    });

    await expect(
      withOneFreeConnection(() => addExtraStudyBlock({ input: {}, sessionId: session.id })),
    ).resolves.toMatchObject({
      block: { extra: true, kind: "learn", lessonId: lessons[0]?.id },
      status: "ready",
    });
  });

  it("offers no more time on a day that's over, and a tap from a screen left on it adds nothing", async () => {
    const { session } = await setup();

    await prisma.studySessionBlock.updateMany({
      data: { status: "skipped" },
      where: { sessionId: session.id },
    });

    await prisma.studySession.update({
      data: { endedAt: SESSION_NOW, startedAt: SESSION_NOW, status: "completed" },
      where: { id: session.id },
    });

    vi.setSystemTime(SESSION_NOW.getTime() + MS_PER_DAY);

    const dayOver = { available: false, lessons: [], maps: null, minutes: 10, reason: "dayOver" };

    const [view, summary] = await Promise.all([
      getStudySession({ input: {}, sessionId: session.id }),
      getStudySessionSummary({ input: {}, sessionId: session.id }),
    ]);

    expect(view.status === "ready" && view.session.extraTime).toStrictEqual(dayOver);
    expect(summary.status === "ready" && summary.summary.extraTime).toStrictEqual(dayOver);

    await expect(addExtraStudyBlock({ input: {}, sessionId: session.id })).resolves.toStrictEqual({
      reason: "dayOver",
      status: "unavailable",
    });

    await expect(
      prisma.studySession.findUniqueOrThrow({
        include: { _count: { select: { blocks: true } } },
        where: { id: session.id },
      }),
    ).resolves.toMatchObject({ _count: { blocks: session.blocks.length }, status: "completed" });
  });

  it("offers ten more minutes only when something is left to practice or learn", async () => {
    const user = await userFixture();

    const { goal, planItems } = await sessionGoalFixture({
      challengesDone: true,
      itemsPerSkill: 0,
      lessons: 1,
      userId: user.id,
    });

    mockSession(user.id);
    const today = await getTodayStudySession({ goalId: goal.id });
    const sessionId = today.status === "ready" ? today.session.id : "";

    await Promise.all([
      prisma.planItem.updateMany({
        data: { status: "done" },
        where: { id: { in: planItems.map((item) => item.id) } },
      }),
      prisma.studySessionBlock.updateMany({ data: { status: "completed" }, where: { sessionId } }),
    ]);

    const nothingLeft = {
      available: false,
      lessons: [],
      maps: null,
      minutes: 0,
      reason: "nothingToStudy",
    };

    const [summary, view] = await Promise.all([
      getStudySessionSummary({ input: {}, sessionId }),
      getTodayStudySession({ goalId: goal.id }),
    ]);

    expect(summary.status === "ready" && summary.summary.extraTime).toStrictEqual(nothingLeft);
    expect(view.status === "ready" && view.session.extraTime).toStrictEqual(nothingLeft);
  });

  it("still sums up a finished day after its goal is deleted, with nothing more to offer", async () => {
    const { goal, session } = await setup();

    await prisma.studySessionBlock.updateMany({
      data: { completedAt: new Date(), status: "completed" },
      where: { sessionId: session.id },
    });

    await prisma.goal.delete({ where: { id: goal.id } });

    const summary = await getStudySessionSummary({ input: {}, sessionId: session.id });

    expect(summary.status === "ready" && summary.summary.extraTime).toStrictEqual({
      available: false,
      lessons: [],
      maps: null,
      minutes: 0,
      reason: "nothingToStudy",
    });
  });

  it("keeps a lesson block's persisted minutes after its library estimate changes", async () => {
    const { goal, lessons, session } = await setup();
    const [first] = session.blocks;

    await Promise.all([
      prisma.lesson.update({ data: { estimatedMinutes: 7 }, where: { id: lessons[0]?.id } }),
      prisma.studySessionBlock.update({ data: { estimatedMinutes: 4 }, where: { id: first?.id } }),
    ]);

    const today = await getTodayStudySession({ goalId: goal.id });

    expect(today.status === "ready" && today.session.blocks[0]).toMatchObject({
      estimatedMinutes: 4,
      lessonId: lessons[0]?.id,
    });
  });
});

const at = (second: number) => new Date(SESSION_NOW.getTime() + second * MS_PER_SECOND);

describe(scoreLessonAnswers, () => {
  it("scores the first answer to a step once when a later replay links to the bank", async () => {
    const user = await userFixture();

    const first = {
      answeredAt: at(1),
      id: crypto.randomUUID(),
      isCorrect: false,
      itemId: null,
      stepId: crypto.randomUUID(),
    };

    const replay = {
      ...first,
      answeredAt: at(2),
      id: crypto.randomUUID(),
      isCorrect: true,
      itemId: crypto.randomUUID(),
    };

    await expect(
      scoreLessonAnswers({ answers: [first, replay], userId: user.id }),
    ).resolves.toStrictEqual({ brainPower: 0, topHyperdrive: 0 });
  });

  it("scores new answers with Hyperdrive and pays replayed questions less", async () => {
    const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

    const [known, first, second] = await Promise.all(
      Array.from({ length: 3 }, () => itemFixture({ skillId: skill.id })),
    );

    await attemptFixture({ answeredAt: at(-600), itemId: known?.id, userId: user.id });

    const answer = (itemId: string | undefined, atSecond: number, isCorrect = true) => ({
      answeredAt: at(atSecond),
      id: crypto.randomUUID(),
      isCorrect,
      itemId: itemId ?? null,
      stepId: null,
    });

    const newOnly = await scoreLessonAnswers({
      answers: [answer(first?.id, 1), answer(second?.id, 2), answer(known?.id, 3, false)],
      userId: user.id,
    });

    expect(newOnly).toStrictEqual({ brainPower: 2 + 4, topHyperdrive: 2 });

    const withReplay = await scoreLessonAnswers({
      answers: [answer(known?.id, 1), answer(first?.id, 2)],
      userId: user.id,
    });

    expect(withReplay).toStrictEqual({ brainPower: 1 + 2, topHyperdrive: 1 });
  });
});
