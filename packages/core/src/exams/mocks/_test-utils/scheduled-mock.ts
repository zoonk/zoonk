import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { mockSession } from "../../../_test-utils/mock-session";
import { pickItemInMock } from "../../../_test-utils/shown-choice";
import {
  SESSION_TODAY,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../../../sessions/_test-utils/session-goal";
import { toBlockPayload } from "../../../sessions/block-payload";
import { getMock } from "../get-mock";
import { saveMockAnswer } from "../save-mock-answer";

function mockStructure(
  method: "itemResponseTheory" | "raw" | "wrongCancelsRight",
  minutes: number,
) {
  return {
    formats: [],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: { description: "How it's scored", method },
      sections: [{ day: null, kind: "objective", minutes, name: "Math", questions: 9 }],
      timeLimitMinutes: minutes,
      totalQuestions: 9,
    },
    rules: [],
    subjects: [],
  };
}

const PAPER_MINUTES = 15;

export async function scheduledMockSetup(
  method: Parameters<typeof mockStructure>[0] = "raw",
  minutes = PAPER_MINUTES,
) {
  const user = await userFixture();

  const blueprint = await examBlueprintFixture({
    ...(method === "itemResponseTheory"
      ? { identityKey: `enem-${crypto.randomUUID()}`, name: "ENEM" }
      : {}),
    structure: mockStructure(method, minutes),
  });

  const fixture = await sessionGoalFixture({
    goal: { examBlueprintId: blueprint.id, kind: "exam" },
    itemsPerSkill: 12,
    userId: user.id,
  });

  await prisma.item.updateMany({
    data: { examBlueprintId: blueprint.id, mockOnly: true },
    where: { skillId: { in: fixture.skills.map((skill) => skill.id) } },
  });

  const [mockItem] = await Promise.all([
    checkpointItemFixture({
      kind: "mock",
      planId: fixture.plan.id,
      position: 10,
      scheduledFor: SESSION_TODAY,
    }),
    prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    }),
  ]);

  mockSession(user.id);

  const record = await studySessionFixture({ goalId: fixture.goal.id, userId: user.id });

  const block = await studySessionBlockFixture({
    estimatedMinutes: minutes,
    kind: "checkpoint",
    payload: toBlockPayload({
      checkpoint: {
        kind: "weekly",
        mock: true,
        mockIdentity: { day: null, fullLength: true },
        passMark: 0,
        phase: null,
        rematch: false,
        timeLimitMinutes: minutes,
      },
      planItemId: mockItem.id,
    }),
    sessionId: record.id,
    status: "active",
  });

  return { ...fixture, blockId: block.id, mockItem, user };
}

export async function runningMock(blockId: string) {
  const result = await getMock(blockId);

  if (result.status !== "ready" || !result.mock.current) {
    throw new Error("Expected a running mock");
  }

  return result.mock;
}

export async function answerRight({ blockId, count }: { blockId: string; count: number }) {
  const running = await runningMock(blockId);
  const answered = (running.current?.questions ?? []).slice(0, count);

  await Promise.all(
    answered.map(async (question) =>
      saveMockAnswer({
        blockId,
        input: {
          answer: await pickItemInMock({ itemId: question.itemId, mockId: blockId }),
          durationMs: 30_000,
          flagged: false,
          itemId: question.itemId,
        },
      }),
    ),
  );

  return running;
}
