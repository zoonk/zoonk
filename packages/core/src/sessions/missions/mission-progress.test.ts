import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { learnerGoalFixture } from "../../learner/_test-utils/learner-goal";
import { STUDY_SESSION_INCLUDE } from "../_utils/study-session-access";
import { toBlockPayload } from "../block-payload";
import { getDayMissions } from "./get-day-missions";
import { settleMissions } from "./settle-missions";

async function readMissions(sessionId: string) {
  return getDayMissions({
    session: foundRow(
      await db.query.studySessions.findFirst({
        ...STUDY_SESSION_INCLUDE,
        where: { id: sessionId },
      }),
    ),
  });
}

async function goalActivityFixture({ goalId, userId }: { goalId: string; userId: string }) {
  const thread = foundRow(
    await db
      .insert(tables.lessonQuestionThreads)
      .values({ goalId, kind: "plan", userId })
      .returning(),
  );

  await Promise.all([
    db
      .insert(tables.lessonQuestions)
      .values({
        contextKind: "lesson",
        contextSnapshot: {},
        goalId,
        question: "Why?",
        requestFingerprint: crypto.randomUUID(),
        requestId: crypto.randomUUID(),
        threadId: thread.id,
      }),
    db
      .insert(tables.languageConversations)
      .values({
        endedAt: new Date(),
        goalId,
        kind: "practice",
        language: "en",
        level: "A2",
        minutes: 5,
        scenario: {},
        spokenSeconds: 60,
        startedAt: new Date(),
        status: "completed",
        targetLanguage: "es",
        titleSnapshot: "At the market",
        userId,
      }),
    learningEventFixture({ goalId, kind: "review", lessonKind: "pronunciationReview", userId }),
  ]);
}

describe("progress of missions done outside the day's blocks", () => {
  it("counts only the session's own goal's activity", async () => {
    const user = await userFixture();

    const [mine, other] = await Promise.all([
      learnerGoalFixture({ rounds: [1], userId: user.id }),
      learnerGoalFixture({ rounds: [1], userId: user.id }),
    ]);

    const missions = {
      picks: [
        { anchor: {}, kind: "askBuddy", total: 1 },
        { anchor: {}, kind: "call", total: 1 },
        { anchor: {}, kind: "pronunciation", total: 1 },
      ],
      version: 1,
    };

    const [mineDay, otherDay] = await Promise.all([
      studySessionFixture({ goalId: mine.goal.id, missions, userId: user.id }),
      studySessionFixture({ goalId: other.goal.id, missions, userId: user.id }),
    ]);

    await goalActivityFixture({ goalId: mine.goal.id, userId: user.id });

    const [mineMissions, otherMissions] = await Promise.all([
      readMissions(mineDay.id),
      readMissions(otherDay.id),
    ]);

    expect(mineMissions.map((mission) => [mission.kind, mission.status])).toStrictEqual([
      ["askBuddy", "done"],
      ["call", "done"],
      ["pronunciation", "done"],
    ]);

    expect(otherMissions.map((mission) => [mission.kind, mission.status])).toStrictEqual([
      ["askBuddy", "todo"],
      ["call", "todo"],
      ["pronunciation", "todo"],
    ]);
  });
});

describe("progress of saved missions", () => {
  it.each([
    ["review", "review"],
    ["challenge", "checkpoint"],
  ] as const)("counts %s only when work is finished", async (kind, blockKind) => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const planItemId = crypto.randomUUID();

    const session = await studySessionFixture({
      goalId: goal.id,
      missions: { picks: [{ anchor: { blockKind, planItemId }, kind, total: 1 }], version: 1 },
      userId: user.id,
    });

    const block = await studySessionBlockFixture({
      kind: blockKind,
      payload: toBlockPayload({ planItemId }),
      sessionId: session.id,
    });

    const read = async () =>
      getDayMissions({
        session: foundRow(
          await db.query.studySessions.findFirst({
            ...STUDY_SESSION_INCLUDE,
            where: { id: session.id },
          }),
        ),
      });

    await expect(read()).resolves.toMatchObject([{ done: 0, kind, status: "todo", total: 1 }]);

    await db
      .update(tables.studySessionBlocks)
      .set({ status: "active" })
      .where(eq(tables.studySessionBlocks.id, block.id));

    await expect(read()).resolves.toMatchObject([{ done: 0, kind, status: "todo", total: 1 }]);

    await db
      .update(tables.studySessionBlocks)
      .set({
        completedAt: new Date(),
        finishedOn: session.localDate,
        payload: toBlockPayload({
          milestoneReward: { bossWon: kind === "challenge", brainPower: { after: 10, before: 0 } },
          planItemId,
        }),
        status: "completed",
      })
      .where(eq(tables.studySessionBlocks.id, block.id));

    await expect(read()).resolves.toMatchObject([{ done: 1, kind, status: "done", total: 1 }]);
  });

  it.each([false, true])("settles a challenge only for a win: %s", async (bossWon) => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const planItemId = crypto.randomUUID();

    const session = await studySessionFixture({
      goalId: goal.id,
      missions: {
        picks: [{ anchor: { blockKind: "checkpoint", planItemId }, kind: "challenge", total: 1 }],
        version: 1,
      },
      userId: user.id,
    });

    const block = await studySessionBlockFixture({
      completedAt: new Date(),
      kind: "checkpoint",
      payload: toBlockPayload({
        milestoneReward: { bossWon, brainPower: { after: 10, before: 0 } },
        planItemId,
      }),
      sessionId: session.id,
      status: "completed",
    });

    await expect(readMissions(session.id)).resolves.toMatchObject([
      { done: bossWon ? 1 : 0, kind: "challenge", status: bossWon ? "done" : "todo", total: 1 },
    ]);

    await expect(
      settleMissions({
        blockId: block.id,
        revalidation: "skip",
        sessionId: session.id,
        userId: user.id,
      }),
    ).resolves.toMatchObject({ newlyDone: bossWon ? [{ kind: "challenge" }] : [] });

    await expect(readMissions(session.id)).resolves.toMatchObject([
      { done: bossWon ? 1 : 0, status: bossWon ? "done" : "todo" },
    ]);
  });

  it("finishes a chapter only after every captured remaining lesson is done", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });
    const lessons = await Promise.all([libraryLessonFixture(), libraryLessonFixture()]);

    const session = await studySessionFixture({
      goalId: goal.id,
      missions: {
        picks: [
          {
            anchor: { lessonIds: lessons.map((lesson) => lesson.id) },
            kind: "finishChapter",
            total: 2,
          },
        ],
        version: 1,
      },
      userId: user.id,
    });

    const items = await Promise.all(
      lessons.map((lesson, position) =>
        planItemFixture({ lessonId: lesson.id, planId: plan.id, position }),
      ),
    );

    const read = async () =>
      getDayMissions({
        session: foundRow(
          await db.query.studySessions.findFirst({
            ...STUDY_SESSION_INCLUDE,
            where: { id: session.id },
          }),
        ),
      });

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(eq(tables.planItems.id, foundRow(items[0]).id));

    await expect(read()).resolves.toMatchObject([
      { done: 1, kind: "finishChapter", status: "todo", total: 2 },
    ]);

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(eq(tables.planItems.id, foundRow(items[1]).id));

    await expect(read()).resolves.toMatchObject([
      { done: 2, kind: "finishChapter", status: "done", total: 2 },
    ]);
  });
});
