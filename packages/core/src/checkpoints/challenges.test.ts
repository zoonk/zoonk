import { db, eq, foundRow, tables } from "@zoonk/db";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { SESSION_NOW, reachedFightFixture } from "../sessions/_test-utils/session-goal";
import { getBlockItemIds, readBlockPayload } from "../sessions/block-payload";
import { getChallenge } from "./get-challenge";
import { startChallenge } from "./start-challenge";

async function bossSetup(options?: { itemsPerSkill: number }) {
  const fixture = await reachedFightFixture(options);

  await db
    .update(tables.plans)
    .set({ inputsKey: "stages:test" })
    .where(eq(tables.plans.id, fixture.plan.id));

  return fixture;
}

async function challengeOf(planItemId: string) {
  const result = await getChallenge({ planItemId });

  if (result.status !== "ready") {
    throw new Error(`Expected the challenge, got ${result.status}`);
  }

  return result.challenge;
}

describe("a stage's fight", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("with too few questions, Start asks for them to be written, then starts with the ones written since", async () => {
    const { boss, skills } = await bossSetup({ itemsPerSkill: 1 });

    await expect(challengeOf(boss.id)).resolves.toMatchObject({
      passMark: 5,
      questions: 7,
      status: "ready",
    });

    await expect(startChallenge({ input: {}, planItemId: boss.id })).resolves.toStrictEqual({
      status: "questionsNeeded",
    });

    await Promise.all(
      Array.from({ length: 4 }, () =>
        itemFixture({ content: choiceItemContent(), skillId: skills[0]?.id ?? "" }),
      ),
    );

    await expect(startChallenge({ input: {}, planItemId: boss.id })).resolves.toStrictEqual({
      status: "questionsNeeded",
    });

    const started = await startChallenge({ input: { afterWriting: true }, planItemId: boss.id });

    if (started.status !== "ready") {
      throw new Error(`Expected the challenge to start, got ${started.status}`);
    }

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: started.destination.blockId } }),
    );

    expect(block).toMatchObject({ estimatedMinutes: 9, status: "active" });
    expect(getBlockItemIds(readBlockPayload(block))).toHaveLength(6);
    expect(readBlockPayload(block).checkpoint).toMatchObject({ passMark: 5 });
  });

  it("is only the learner's own", async () => {
    const [{ boss }, other] = await Promise.all([bossSetup(), userFixture()]);
    mockSession(other.id);

    await expect(getChallenge({ planItemId: boss.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(startChallenge({ input: {}, planItemId: boss.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});
