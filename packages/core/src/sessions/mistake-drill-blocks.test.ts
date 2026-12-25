import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { pickInBlock } from "../_test-utils/shown-choice";
import { gradeChoiceAnswer, parseChoiceItem } from "../learner/_utils/choice-items";
import { answerBlockInOrder } from "./_test-utils/answer-block";
import { SESSION_NOW, daysAgo } from "./_test-utils/session-goal";
import { answerStudyQuestion } from "./answer-study-question";
import { readBlockPayload, toBlockPayload } from "./block-payload";
import { finishStudyBlock } from "./finish-study-block";
import { getStudyBlock } from "./get-study-block";

async function drillBlockFixture(
  drill: Record<string, unknown>,
  kind: "practice" | "review" = "practice",
) {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

  const [item, goal] = await Promise.all([
    itemFixture({ content: choiceItemContent(), skillId: skill.id }),
    goalFixture({ timezone: "UTC", userId: user.id }),
  ]);

  const [mistake, session] = await Promise.all([
    mistakeFixture({
      createdAt: daysAgo(2),
      itemId: item.id,
      skillId: skill.id,
      snapshot: gradeChoiceAnswer({ answer: { selectedIndex: 1 }, item: parseChoiceItem(item)! })
        .snapshot,
      userId: user.id,
    }),
    studySessionFixture({ goalId: goal.id, userId: user.id }),
  ]);

  const block = await studySessionBlockFixture({
    kind,
    payload: { drills: [{ ...drill, itemIds: [item.id], mistakeId: mistake.id }] },
    sessionId: session.id,
    startedAt: new Date(),
    status: "active",
  });

  mockSession(user.id);

  return { block, item, mistake, session, user };
}

describe("mistake drills in today's session", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads a drill without a kind as a plain retry", async () => {
    const { block, item, mistake, session } = await drillBlockFixture({});
    const detail = await getStudyBlock({ blockId: block.id, sessionId: session.id });

    expect(detail.status === "ready" && detail.detail.questions).toMatchObject([
      { drill: { kind: "retry", lesson: null }, itemId: item.id, mistakeId: mistake.id },
    ]);
  });

  it("asks a drill saved with a clock again without one, and counts a slow right answer", async () => {
    const { block, item, mistake, session } = await drillBlockFixture({
      kind: "timed",
      timeLimitSeconds: 45,
    });

    const detail = await getStudyBlock({ blockId: block.id, sessionId: session.id });

    expect(detail.status === "ready" && detail.detail.questions[0]?.drill).toStrictEqual({
      kind: "retry",
      lesson: null,
    });

    const result = await answerStudyQuestion({
      blockId: block.id,
      input: {
        answer: pickInBlock({ blockId: block.id, item }),
        durationMs: 90_000,
        itemId: item.id,
      },
      sessionId: session.id,
    });

    expect(result).toMatchObject({
      feedback: { isCorrect: true, mistakeFixed: true, trap: null },
      status: "ready",
    });

    await expect(
      db.query.mistakes.findFirst({ where: { id: mistake.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "fixed" });
  });

  it("credits a mixed Review's capsule and drill answers separately", async () => {
    const { block, item, session, user } = await drillBlockFixture({}, "review");
    const capsule = await itemFixture({ content: choiceItemContent(), skillId: item.skillId });
    const payload = readBlockPayload(block);

    await db
      .update(tables.studySessionBlocks)
      .set({
        payload: toBlockPayload({
          ...payload,
          capsules: [
            {
              format: "rapidFire",
              itemIds: [capsule.id],
              key: `skill:${capsule.skillId}`,
              lessonId: null,
              skillIds: [capsule.skillId],
              title: "Due",
            },
          ],
        }),
      })
      .where(eq(tables.studySessionBlocks.id, block.id));

    await expect(
      answerBlockInOrder({ blockId: block.id, sessionId: session.id }),
    ).resolves.toMatchObject([
      { feedback: { isCorrect: true }, status: "ready" },
      { feedback: { isCorrect: true }, status: "ready" },
    ]);

    const before = await db.query.userProgress.findFirst({ where: { userId: user.id } });

    await finishStudyBlock({ blockId: block.id, input: {}, sessionId: session.id });

    const [progress, events] = await Promise.all([
      db.query.userProgress.findFirst({ where: { userId: user.id } }).then(foundRow),
      db.query.learningEvents.findMany({
        orderBy: { lessonKind: "asc" },
        where: { userId: user.id },
      }),
    ]);

    expect(events).toMatchObject([
      { correctAnswers: 1, kind: "review", lessonKind: "capsule" },
      { correctAnswers: 1, kind: "review", lessonKind: "mistakeDrills" },
    ]);

    expect(events.reduce((sum, event) => sum + event.brainPower, 0)).toBe(
      Number(progress.totalBrainPower - (before?.totalBrainPower ?? 0n)),
    );
  });

  it("keeps a Review made only of drills in the ledger with the Brain Power it added", async () => {
    const { block, item, session, user } = await drillBlockFixture({}, "review");

    await answerStudyQuestion({
      blockId: block.id,
      input: {
        answer: pickInBlock({ blockId: block.id, item }),
        durationMs: 5000,
        itemId: item.id,
      },
      sessionId: session.id,
    });

    const totalBefore = await db.query.userProgress.findFirst({ where: { userId: user.id } });

    await expect(
      finishStudyBlock({ blockId: block.id, input: {}, sessionId: session.id }),
    ).resolves.toMatchObject({ status: "ready" });

    const [progress, events] = await Promise.all([
      db.query.userProgress.findFirst({ where: { userId: user.id } }).then(foundRow),
      db.query.learningEvents.findMany({ where: { userId: user.id } }),
    ]);

    const gained = Number(progress.totalBrainPower - (totalBefore?.totalBrainPower ?? 0n));

    expect(gained).toBeGreaterThan(0);
    expect(events).toMatchObject([{ brainPower: gained, correctAnswers: 1, kind: "review" }]);
  });
});
