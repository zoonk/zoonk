import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { cookies, headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { trackServerEvent } from "./server";
import { trackLearnerEvents } from "./track-learner-event";

const EVENT = { name: "Logbook Viewed" } as const;

async function setup() {
  const user = await userFixture();

  const [active, other] = await Promise.all([
    goalFixture({ kind: "exam", language: "pt", userId: user.id }),
    goalFixture({ kind: "language", language: "es", userId: user.id }),
  ]);

  const plan = await planFixture({ goalId: active.id });

  await Promise.all([
    planItemFixture({ phase: 0, planId: plan.id, position: 0, status: "done" }),
    planItemFixture({ phase: 1, planId: plan.id, position: 1 }),
    learningProfileFixture({ activeGoalId: active.id, userId: user.id }),
  ]);

  return { active, other, user };
}

describe(trackLearnerEvents, () => {
  beforeEach(() => {
    vi.mocked(headers).mockRejectedValue(new Error("`headers` was called outside a request scope"));
  });

  it("sends each event with the active goal's kind, phase and language", async () => {
    const { user } = await setup();

    await trackLearnerEvents({ events: [EVENT, EVENT], platform: "ios", userId: user.id });

    expect(trackServerEvent).toHaveBeenCalledTimes(2);

    expect(trackServerEvent).toHaveBeenCalledWith({
      ...EVENT,
      distinctId: user.id,
      shared: { goal_kind: "exam", is_guest: false, locale: "pt", plan_phase: 1, platform: "ios" },
    });
  });

  it("sends nothing once the learner turned usage data off", async () => {
    const { user } = await setup();

    await prisma.userLearningProfile.update({
      data: { shareUsageData: false },
      where: { userId: user.id },
    });

    await trackLearnerEvents({ events: [EVENT], userId: user.id });

    expect(trackServerEvent).not.toHaveBeenCalled();
  });

  it("sends nothing when the browser sending the request said no, before its account knows", async () => {
    const { user } = await setup();

    vi.mocked(cookies).mockResolvedValueOnce(
      new Map([["ZOONK_USAGE_DATA", { name: "ZOONK_USAGE_DATA", value: "off" }]]) as never,
    );

    await trackLearnerEvents({ events: [EVENT], userId: user.id });

    expect(trackServerEvent).not.toHaveBeenCalled();
  });

  it("sends nothing for someone who isn't a learner, and never fails the caller", async () => {
    await expect(
      trackLearnerEvents({ events: [EVENT], userId: randomUUID() }),
    ).resolves.toBeUndefined();

    await expect(
      trackLearnerEvents({ events: [EVENT], userId: "not-a-uuid" }),
    ).resolves.toBeUndefined();

    expect(trackServerEvent).not.toHaveBeenCalled();
  });
});
