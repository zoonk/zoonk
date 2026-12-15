import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { calculateBeltLevel } from "@zoonk/utils/belt-level";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { settleLearnerMissions } from "../../sessions/missions/settle-learner-missions";
import { answerRight, scheduledMockSetup } from "./_test-utils/scheduled-mock";
import { finishAndSettle } from "./_test-utils/settle-handed-in";
import { startMock } from "./_test-utils/start-mock-block";
import { getMock } from "./get-mock";

async function setDayMissions({
  planItemId,
  sessionId,
}: {
  planItemId: string;
  sessionId: string;
}) {
  await prisma.studySession.update({
    data: {
      missions: {
        picks: [{ anchor: { blockKind: "checkpoint", planItemId }, kind: "mock", total: 1 }],
        version: 1,
      },
    },
    where: { id: sessionId },
  });
}

async function sitMock(blockId: string) {
  await startMock({ blockId, input: {} });
  await answerRight({ blockId, count: 3 });

  await expect(finishAndSettle({ blockId, input: {} })).resolves.toMatchObject({
    status: "finished",
  });
}

async function readMoment(blockId: string) {
  const result = await getMock(blockId);
  return result.status === "ready" ? result.mock.missionMoment : "notReady";
}

describe("a mock's mission moment", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says the mock completed the day's mission on every read that day", async () => {
    const { blockId, planItemId, user } = await scheduledMockSetup();
    const block = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });
    await setDayMissions({ planItemId, sessionId: block.sessionId });

    await sitMock(blockId);

    const mock = await prisma.mockExam.findUniqueOrThrow({ where: { blockId } });
    const source = { id: mock.id, kind: "mockExam" };
    const moment = await readMoment(blockId);

    expect(moment).toMatchObject({
      completed: ["mock"],
      missions: [{ kind: "mock", status: "done" }],
    });

    await expect(readMoment(blockId)).resolves.toStrictEqual(moment);

    const session = await prisma.studySession.findUniqueOrThrow({ where: { id: block.sessionId } });

    expect(session.missions).toMatchObject({ picks: [{ completedBy: source, kind: "mock" }] });

    const progress = await prisma.userProgress.findUniqueOrThrow({ where: { userId: user.id } });

    await expect(finishAndSettle({ blockId, input: {} })).resolves.toMatchObject({
      status: "finished",
    });

    await expect(
      prisma.userProgress.findUniqueOrThrow({ where: { userId: user.id } }),
    ).resolves.toMatchObject({ totalBrainPower: progress.totalBrainPower });

    vi.setSystemTime(new Date(SESSION_NOW.getTime() + 2 * MS_PER_DAY));

    await expect(readMoment(blockId)).resolves.toBeNull();
  });

  it("keeps the level its Brain Power reached for every read of its result", async () => {
    const { blockId, user } = await scheduledMockSetup();

    await prisma.userProgress.upsert({
      create: { lastActiveAt: SESSION_NOW, totalBrainPower: 249n, userId: user.id },
      update: { totalBrainPower: 249n },
      where: { userId: user.id },
    });

    await sitMock(blockId);

    const read = async () => {
      const result = await getMock(blockId);
      return result.status === "ready" ? result.mock.reached : "notReady";
    };

    const progress = await prisma.userProgress.findUniqueOrThrow({ where: { userId: user.id } });
    const { color, level } = calculateBeltLevel(Number(progress.totalBrainPower));

    expect(level).toBeGreaterThan(1);

    const crossing = { brainPower: Number(progress.totalBrainPower), color, level };

    await expect(read()).resolves.toMatchObject({ level: crossing });

    await prisma.userProgress.update({
      data: { totalBrainPower: { increment: 1000 } },
      where: { userId: user.id },
    });

    await expect(read()).resolves.toMatchObject({ level: crossing });
  });

  it("reads a finished mock whose saved story offers practice for a named area", async () => {
    const { blockId } = await scheduledMockSetup();
    await sitMock(blockId);

    const block = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });

    await prisma.studySessionBlock.update({
      data: {
        payload: {
          ...(isJsonObject(block.payload) ? block.payload : {}),
          missionResult: {
            completed: ["mock"],
            story: {
              completed: ["mock"],
              offered: [
                {
                  done: 0,
                  kind: "practice",
                  opens: { areaId: "mathematics", kind: "areaPractice" },
                  status: "todo",
                  total: 1,
                },
              ],
            },
          },
        },
      },
      where: { id: blockId },
    });

    await expect(getMock(blockId)).resolves.toMatchObject({
      mock: { status: "finished" },
      status: "ready",
    });
  });

  it("keeps the Energy milestone on an old mock result without a saved level total", async () => {
    const { blockId } = await scheduledMockSetup();
    await sitMock(blockId);

    const mock = await prisma.mockExam.findUniqueOrThrow({ where: { blockId } });

    await prisma.mockExam.update({
      data: {
        result: {
          ...(isJsonObject(mock.result) ? mock.result : {}),
          reached: { energy: 80, level: { color: "white", level: 2 } },
        },
      },
      where: { id: mock.id },
    });

    await expect(getMock(blockId)).resolves.toMatchObject({
      mock: { reached: { energy: 80, level: null } },
      status: "ready",
    });
  });

  it("says what its speaking paper's calls did to the day's missions", async () => {
    const user = await userFixture();
    const sectionId = randomUUID();

    const goal = await goalFixture({
      kind: "exam",
      targetLanguage: "es",
      timezone: "UTC",
      userId: user.id,
    });

    const [call] = await Promise.all([
      prisma.languageConversation.create({
        data: {
          endedAt: SESSION_NOW,
          goalId: goal.id,
          kind: "examSpeaking",
          language: "pt",
          level: "B2",
          minutes: 6,
          scenario: {},
          sectionId,
          spokenSeconds: 300,
          startedAt: SESSION_NOW,
          status: "completed",
          targetLanguage: "es",
          titleSnapshot: "Tarea 1",
          userId: user.id,
        },
      }),
      studySessionFixture({
        goalId: goal.id,
        localDate: new Date("2026-09-30T00:00:00Z"),
        missions: { picks: [{ anchor: {}, kind: "call", total: 1 }], version: 1 },
        userId: user.id,
      }),
    ]);

    await settleLearnerMissions({
      source: { id: call.id, kind: "conversation" },
      timeZone: "UTC",
      userId: user.id,
    });

    const mock = await prisma.mockExam.create({
      data: {
        conditions: {
          day: null,
          examQuestions: null,
          fullLength: true,
          partialCredit: "allOrNothing",
          purpose: "practice",
          reused: 0,
          scoring: "raw",
          sections: [
            {
              essays: [],
              itemIds: [],
              kind: "speaking",
              minutes: 40,
              name: "Expresión e interacción orales",
              questions: 0,
              routing: null,
              speakingSectionId: sectionId,
            },
          ],
          shape: { area: null, day: null, kind: "full" },
          startTime: null,
          timeZone: null,
          timedOutSections: [],
          wrongPenalty: 1,
        },
        finishedAt: SESSION_NOW,
        goalId: goal.id,
        sectionIndex: 1,
        sectionStartedAt: SESSION_NOW,
        startedAt: SESSION_NOW,
        status: "finished",
        userId: user.id,
      },
    });

    mockSession(user.id);

    await expect(readMoment(mock.id)).resolves.toMatchObject({
      completed: ["call"],
      missions: [{ kind: "call", status: "done" }],
    });
  });
});
