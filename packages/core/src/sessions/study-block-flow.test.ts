import { countRows, found, prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { answerBlockInOrder } from "./_test-utils/answer-block";
import { dailyReviewFixture } from "./_test-utils/block-questions";
import { SESSION_NOW, dueSkillFixture, sessionGoalFixture } from "./_test-utils/session-goal";
import { answerStudyQuestion } from "./answer-study-question";
import { finishStudyBlock } from "./finish-study-block";
import { getStudyBlock } from "./get-study-block";
import { startStudyBlock } from "./start-study-block";

async function setup() {
  const user = await userFixture();
  const fixture = await sessionGoalFixture({ fightsDone: true, lessons: 2, userId: user.id });
  const [firstSkill] = fixture.skills;

  assert(fixture.planItems[0]);

  await Promise.all([
    found(
      prisma.orm.public.PlanItem.where({ id: fixture.planItems[0].id }).updateAll({
        status: "done",
      }),
    ),
    dueSkillFixture({ skillId: firstSkill?.id ?? "", userId: user.id }),
  ]);

  mockSession(user.id);
  const { block, session } = await dailyReviewFixture(fixture.goal.id);
  return { block, session, user };
}

describe("study session blocks", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("settles a block once and says what's missing before it can finish", async () => {
    const { block, session, user } = await setup();
    const blockId = block.id;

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
      countRows(
        prisma.orm.public.LearningEvent.where({
          kind: "review",
          lessonKind: "capsule",
          userId: user.id,
        }),
      ),
    ).resolves.toBe(1);
  });

  it("keeps a lesson check answer separate from the same study block question", async () => {
    const { block, session, user } = await setup();
    const blockId = block.id;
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
    const { block, session } = await setup();
    const stranger = await userFixture();

    mockSession(stranger.id);

    await expect(
      getStudyBlock({ blockId: block.id, sessionId: session.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      startStudyBlock({ blockId: block.id, input: {}, sessionId: session.id }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
