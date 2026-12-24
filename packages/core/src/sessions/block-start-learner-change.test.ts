import { countRows, prisma } from "@zoonk/db";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { revalidateTag } from "next/cache";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { readBlockPayload } from "./block-payload";
import { startStudyBlock } from "./start-study-block";

async function setup() {
  freezeClock();
  const user = await userFixture();
  const { goal, plan } = await unplannedGoalFixture({ timezone: "UTC", userId: user.id });
  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

  const block = await studySessionBlockFixture({
    position: 0,
    sessionId: session.id,
    status: "active",
  });

  mockSession(user.id);
  return { block, plan, session, user };
}

async function versions({ plan }: Awaited<ReturnType<typeof setup>>) {
  const saved = await prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow();
  return { inputVersion: saved.inputVersion };
}

function start(day: Awaited<ReturnType<typeof setup>>, blockId = day.block.id) {
  return startStudyBlock({ blockId, input: { timeZone: "UTC" }, sessionId: day.session.id });
}

describe("block starts", () => {
  it("commits one visible start for concurrent requests and keeps a running retry read-only", async () => {
    const day = await setup();
    const before = await versions(day);
    const results = await Promise.all([start(day), start(day)]);

    expect(results.map((result) => result.status)).toStrictEqual(["ready", "ready"]);
    expect(revalidateTag).not.toHaveBeenCalled();

    const active = await prisma.orm.public.StudySessionBlock.where({
      id: day.block.id,
    }).firstOrThrow();

    expect(active.status).toBe("active");
    expect(readBlockPayload(active).timing?.activeAt).toBeTypeOf("string");

    const changed = { ...before };

    await expect(versions(day)).resolves.toStrictEqual(changed);

    vi.setSystemTime(new Date(Date.now() + 60_000));

    await expect(start(day)).resolves.toStrictEqual(results[0]);
    await expect(versions(day)).resolves.toStrictEqual(changed);

    await expect(
      prisma.orm.public.StudySessionBlock.where({ id: day.block.id }).firstOrThrow(),
    ).resolves.toStrictEqual(active);

    await expect(
      countRows(
        prisma.orm.public.LearningEvent.where({
          goalId: day.session.goalId,
          kind: "session",
          userId: day.user.id,
        }),
      ),
    ).resolves.toBe(0);
  });

  it("publishes the switch and the paused block's resume using each block’s own clock", async () => {
    const day = await setup();

    const other = await studySessionBlockFixture({
      position: 1,
      sessionId: day.session.id,
      status: "active",
    });

    const before = await versions(day);

    await expect(start(day)).resolves.toMatchObject({ status: "ready" });

    vi.setSystemTime(new Date(Date.now() + 60_000));

    await expect(start(day, other.id)).resolves.toMatchObject({ status: "ready" });

    const paused = await prisma.orm.public.StudySessionBlock.where({
      id: day.block.id,
    }).firstOrThrow();

    expect(readBlockPayload(paused).timing).toMatchObject({ activeAt: null, elapsedMs: 60_000 });
    await expect(start(day)).resolves.toMatchObject({ status: "ready" });

    await expect(versions(day)).resolves.toStrictEqual({ ...before });

    const resumed = await prisma.orm.public.StudySessionBlock.where({
      id: day.block.id,
    }).firstOrThrow();

    expect(readBlockPayload(resumed).timing).toMatchObject({
      activeAt: new Date().toISOString(),
      elapsedMs: 60_000,
    });

    await expect(
      countRows(
        prisma.orm.public.LearningEvent.where({
          goalId: day.session.goalId,
          kind: "session",
          userId: day.user.id,
        }),
      ),
    ).resolves.toBe(0);
  });
});
