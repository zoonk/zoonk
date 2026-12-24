import { randomUUID } from "node:crypto";
import { found, prisma } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { reviewRunsInline } from "../../_test-utils/review-runs";
import {
  examTaskCallFixture,
  speakingSittingFixture,
} from "../../exams/mocks/_test-utils/speaking-sitting";
import { getSpeakingPaper } from "../exam-speaking/get-speaking-paper";
import { getSpeakingSection } from "../exam-speaking/get-speaking-section";
import { completeLanguageConversation } from "./complete-language-conversation";
import { getLanguageConversation } from "./get-language-conversation";
import { listCalls } from "./list-calls";

/** A sitting whose DELE B2 paper is graded whole, so its estimate adds up once shown. */
async function sittingTask() {
  const user = await userFixture();
  const sectionId = randomUUID();

  const [call, mock] = await Promise.all([
    examTaskCallFixture({ sectionId, task: "t1", userId: user.id }),
    speakingSittingFixture({ sectionId, userId: user.id }),
    examTaskCallFixture({ sectionId, task: "t2", userId: user.id }),
    examTaskCallFixture({ sectionId, task: "t3", userId: user.id }),
  ]);

  mockSession(user.id);
  return { call, mock, sectionId, user };
}

async function readCall(conversationId: string) {
  const read = await getLanguageConversation(conversationId);

  if (read.status !== "ready") {
    throw new Error(`Expected the call, got ${read.status}`);
  }

  return read.conversation;
}

function replayCompletion(conversationId: string) {
  return completeLanguageConversation({
    conversationId,
    input: { connectionId: randomUUID(), spokenSeconds: 120, timeZone: "UTC", turns: [] },
    runs: reviewRunsInline,
  });
}

describe("a running mock's speaking task", () => {
  it("withholds its grades on every read until the sitting ends, then shows them", async () => {
    const { call, mock, sectionId, user } = await sittingTask();
    const { goal } = await languageGoalFixture({ userId: user.id });

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        details: { examName: "DELE" },
        targetLanguage: "es",
        title: "DELE B2",
      }),
    );

    await found(
      prisma.orm.public.LanguageConversation.where({ id: call.id }).updateAll({
        goalId: goal.id,
        startedAt: new Date(),
      }),
    );

    const readLastTry = async () => {
      const result = await getSpeakingPaper({ goalId: goal.id });

      if (result.status !== "ready" || !result.paper) {
        throw new Error("Missing paper");
      }

      return result.paper.tasks.find((task) => task.key === "t1")?.lastTry;
    };

    await expect(readLastTry()).resolves.toBeNull();
    await expect(listCalls({ goalId: goal.id })).resolves.toMatchObject({ history: { items: [] } });

    await expect(readCall(call.id)).resolves.toMatchObject({
      result: { feedback: null },
      runningMockId: mock.id,
      status: "completed",
    });

    await expect(replayCompletion(call.id)).resolves.toMatchObject({
      conversation: { result: { feedback: null }, runningMockId: mock.id, status: "completed" },
      status: "completed",
    });

    await expect(getSpeakingSection(sectionId)).resolves.toMatchObject({
      section: {
        estimate: { complete: false, high: null, low: null, typed: false },
        tasks: [
          { conversationId: call.id, status: "completed" },
          { status: "completed" },
          { status: "completed" },
        ],
      },
      status: "ready",
    });

    await found(
      prisma.orm.public.MockExam.where({ id: mock.id }).updateAll({
        finishedAt: new Date(),
        status: "finished",
      }),
    );

    await expect(readLastTry()).resolves.toMatchObject({ conversationId: call.id });

    await expect(listCalls({ goalId: goal.id })).resolves.toMatchObject({
      history: { items: [{ conversationId: call.id, rated: expect.any(Number) }] },
    });

    await expect(readCall(call.id)).resolves.toMatchObject({
      result: { feedback: { kind: "examSpeaking" } },
      runningMockId: null,
    });

    await expect(getSpeakingSection(sectionId)).resolves.toMatchObject({
      section: { estimate: { complete: true, high: expect.any(Number), low: expect.any(Number) } },
    });
  });

  it("names a scheduled sitting by its block, as the mock's routes take it", async () => {
    const { call, mock, user } = await sittingTask();
    const session = await studySessionFixture({ userId: user.id });
    const block = await studySessionBlockFixture({ kind: "checkpoint", sessionId: session.id });

    await found(prisma.orm.public.MockExam.where({ id: mock.id }).updateAll({ blockId: block.id }));

    await expect(readCall(call.id)).resolves.toMatchObject({ runningMockId: block.id });
  });

  it("keeps a standalone paper, a ready task and a run-out sitting's task readable", async () => {
    const user = await userFixture();

    const [standalone, ready] = await Promise.all([
      examTaskCallFixture({ userId: user.id }),
      examTaskCallFixture({ status: "ready", userId: user.id }),
    ]);

    const runOutSection = randomUUID();

    const [runOut] = await Promise.all([
      examTaskCallFixture({ sectionId: runOutSection, userId: user.id }),
      speakingSittingFixture({
        itemIds: [randomUUID(), randomUUID()],
        sectionId: runOutSection,
        sectionStartedAt: new Date(Date.now() - MS_PER_DAY),
        userId: user.id,
      }),
      ready.sectionId && speakingSittingFixture({ sectionId: ready.sectionId, userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(readCall(standalone.id)).resolves.toMatchObject({
      result: { feedback: { kind: "examSpeaking" } },
      runningMockId: null,
    });

    await expect(readCall(ready.id)).resolves.toMatchObject({ result: null, runningMockId: null });

    await expect(readCall(runOut.id)).resolves.toMatchObject({
      result: { feedback: { kind: "examSpeaking" } },
      runningMockId: null,
    });
  });

  it("never reads another learner's sitting", async () => {
    const [{ call, sectionId }, other] = await Promise.all([sittingTask(), userFixture()]);

    await speakingSittingFixture({ sectionId, userId: other.id });

    await prisma.orm.public.MockExam.where({ userId: call.userId }).updateAndCount({
      finishedAt: new Date(),
      status: "finished",
    });

    await expect(readCall(call.id)).resolves.toMatchObject({ runningMockId: null });
  });
});
