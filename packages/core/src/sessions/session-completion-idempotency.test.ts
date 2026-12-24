import { countRows, prisma } from "@zoonk/db";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { pickInBlock } from "../_test-utils/shown-choice";
import { unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { answerStudyQuestion } from "./answer-study-question";
import { toBlockPayload } from "./block-payload";
import { finishStudyBlock } from "./finish-study-block";
import { startStudyBlock } from "./start-study-block";

async function setup() {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);
  const { goal, plan } = await unplannedGoalFixture({ timezone: "UTC", userId: user.id });
  const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

  const block = await studySessionBlockFixture({
    estimatedMinutes: 3,
    kind: "practice",
    payload: toBlockPayload({ itemIds: [item.id], skillIds: [skill.id] }),
    sessionId: session.id,
    status: "active",
  });

  mockSession(user.id);

  await expect(
    startStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId: session.id }),
  ).resolves.toMatchObject({ status: "ready" });

  await expect(
    answerStudyQuestion({
      blockId: block.id,
      input: {
        answer: pickInBlock({ blockId: block.id, item }),
        durationMs: 1000,
        itemId: item.id,
        timeZone: "UTC",
      },
      sessionId: session.id,
    }),
  ).resolves.toMatchObject({ status: "ready" });

  return { block, plan, session, user };
}

function finish({ block, session }: Awaited<ReturnType<typeof setup>>) {
  return finishStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId: session.id });
}

async function readVersions({ plan }: Awaited<ReturnType<typeof setup>>) {
  const saved = await prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow();
  return { inputVersion: saved.inputVersion };
}

describe("settling a finished stop", () => {
  it("commits a single reward and completion follow-up across concurrent retries", async () => {
    const fixture = await setup();
    const { block, session, user } = fixture;
    const [first, second] = await Promise.all([finish(fixture), finish(fixture)]);

    expect([first.status, second.status]).toStrictEqual(["ready", "ready"]);

    const versions = await readVersions(fixture);

    await expect(finish(fixture)).resolves.toMatchObject({ status: "ready" });
    await expect(readVersions(fixture)).resolves.toStrictEqual(versions);

    await expect(
      countRows(
        prisma.orm.public.FollowUp.where({
          key: block.id,
          kind: "settleSessionDay",
          userId: user.id,
        }),
      ),
    ).resolves.toBe(1);

    await expect(
      prisma.orm.public.StudySessionBlock.where({ id: block.id }).first(),
    ).resolves.toMatchObject({
      finishedOn: expect.any(Date),
      sessionId: session.id,
      status: "completed",
    });
  });
});
