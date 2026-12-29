import { randomUUID } from "node:crypto";
import { db, matching, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { mockSession } from "../../../_test-utils/mock-session";
import { pickItemInMock } from "../../../_test-utils/shown-choice";
import { blueprintStructure } from "../../../library/exams/_test-utils/exam-structure";
import { sessionGoalFixture } from "../../../sessions/_test-utils/session-goal";
import { toBlockPayload } from "../../../sessions/block-payload";
import { getMock } from "../get-mock";
import { getMockOptions } from "../get-mock-options";
import { type MockView } from "../mock-contract";
import { saveMockAnswer } from "../save-mock-answer";
import { startAnytimeMock } from "../start-anytime-mock";

function mockStructure(
  method: "itemResponseTheory" | "raw" | "wrongCancelsRight",
  minutes: number,
) {
  return blueprintStructure({
    mock: {
      scoring: { description: "How it's scored", method },
      sections: [{ day: null, kind: "objective", minutes, name: "Math", questions: 9 }],
      timeLimitMinutes: minutes,
      totalQuestions: 9,
    },
  });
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

  await db
    .update(tables.items)
    .set({ examBlueprintId: blueprint.id, heldFor: "mock" })
    .where(matching.items({ skillId: { in: fixture.skills.map((skill) => skill.id) } }));

  await subscriptionFixture({ referenceId: user.id });

  // An older plan's mock block names a plan item that no longer exists.
  const planItemId = randomUUID();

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
        rematch: false,
        timeLimitMinutes: minutes,
      },
      planItemId,
    }),
    sessionId: record.id,
    status: "active",
  });

  return { ...fixture, blockId: block.id, planItemId, user };
}

export async function readMock(id: string): Promise<MockView> {
  const result = await getMock(id);

  if (result.status !== "ready") {
    throw new Error("Expected the mock");
  }

  return result.mock;
}

export async function runningMock(blockId: string) {
  const mock = await readMock(blockId);

  if (!mock.current) {
    throw new Error("Expected a running mock");
  }

  return mock;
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

export async function firstAnytimeShape(goalId: string) {
  const options = await getMockOptions({ goalId });
  const option = options.status === "ready" ? options.view.options[0] : undefined;

  if (!option) {
    throw new Error("Expected a mock to take any time");
  }

  return { area: option.area, day: option.day, kind: option.kind };
}

export async function startAnytime(goalId: string) {
  const shape = await firstAnytimeShape(goalId);
  const started = await startAnytimeMock({ goalId, input: { shape } });

  if (started.status !== "started") {
    throw new Error(`Expected a started mock, got ${started.status}`);
  }

  return { id: started.id, shape };
}
