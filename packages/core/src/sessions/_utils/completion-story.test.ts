import { db, eq, tables } from "@zoonk/db";
import { milestoneFixture } from "@zoonk/testing/fixtures/memory";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { courseGoalFixture } from "../../view-models/_test-utils/course-goal";
import { toBlockPayload } from "../block-payload";
import { type StoryFacts, doneBeat } from "../story-facts";
import { keepBlockStory, withLiveAwards } from "./completion-story";

async function finishedBlock(facts: (goalId: string) => Partial<StoryFacts>) {
  const user = await userFixture();

  const { goal, plan } = await courseGoalFixture({
    statuses: ["done", "done", "done", "done"],
    userId: user.id,
  });

  await db
    .update(tables.plans)
    .set({ inputsKey: "stages:3:saved" })
    .where(eq(tables.plans.id, plan.id));

  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

  const completedAt = new Date();
  const block = await studySessionBlockFixture({ sessionId: session.id });

  await db
    .update(tables.studySessionBlocks)
    .set({
      completedAt,
      finishedOn: session.localDate,
      payload: toBlockPayload({
        storyFacts: {
          brainPower: { after: 0, before: 0 },
          energy: { after: 0, before: 0 },
          opening: doneBeat({
            brainPower: 0,
            completionId: block.id,
            correct: 1,
            taskKind: "practice",
            total: 1,
          }),
          ...facts(goal.id),
        },
      }),
      status: "completed",
    })
    .where(eq(tables.studySessionBlocks.id, block.id));

  mockSession(user.id);
  return { block, completedAt, goal, user };
}

const FINISHED_BLOCK = {
  brainPower: 90,
  id: "block:1",
  kind: "block",
  lessonsDone: 2,
  nextKind: null,
  stage: null,
  stops: [
    { kind: "lesson", status: "done" },
    { kind: "lesson", status: "known" },
    { kind: "lesson", status: "done" },
    { kind: "practice", status: "skipped" },
  ],
  title: "Inside the atom",
} satisfies StoryFacts["finishedBlock"];

describe("a finish that ends its block and its goal", () => {
  it("plays the finished block and the next level after an award carried from earlier", async () => {
    const { block, completedAt, goal, user } = await finishedBlock((goalId) => ({
      finishedBlock: FINISHED_BLOCK,
      finishedGoalId: goalId,
    }));

    await milestoneFixture({
      earnedAt: new Date(completedAt.getTime() - 60_000),
      key: "yellow",
      kind: "belt",
      userId: user.id,
    });

    const kept = await keepBlockStory({ blockId: block.id, userId: user.id });

    if (!kept.story) {
      throw new Error("Expected the block's story");
    }

    const { beats } = await withLiveAwards({
      completedAt,
      story: kept.story,
      timeZone: "UTC",
      userId: user.id,
    });

    expect(beats).toMatchObject([
      { kind: "done" },
      { carried: true, key: "yellow", kind: "milestone" },
      FINISHED_BLOCK,
      { kind: "nextLevel", offer: { goalId: goal.id, kind: "level", level: "beginner" } },
    ]);

    await expect(keepBlockStory({ blockId: block.id, userId: user.id })).resolves.toStrictEqual(
      kept,
    );
  });
});
