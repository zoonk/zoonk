import { countRows, found, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { changeDuringSnapshot } from "../../learner/_test-utils/intercept-queries";
import { canReuseMockItems } from "./_utils/create-anytime-mock";
import { getMockOptions } from "./get-mock-options";
import { type MockResult } from "./mock-contract";

const RESULT: MockResult = {
  areas: [],
  blank: 0,
  calibration: null,
  coherence: null,
  correct: 1,
  irt: null,
  minutesUsed: 10,
  net: null,
  plannedMinutes: 10,
  preparation: null,
  previous: null,
  scoring: "raw",
  topics: [],
  total: 2,
  unansweredAtTimeout: 0,
};

describe(getMockOptions, () => {
  it("uses the chooser request instant for the rolling ten-sitting window", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "exam", userId: user.id });
    const now = new Date("2025-01-10T00:00:00Z");

    await prisma.orm.public.MockExam.createAndCount(
      Array.from({ length: 10 }, () => ({
        conditions: { purpose: "practice" },
        goalId: goal.id,
        sectionStartedAt: now,
        startedAt: now,
        status: "finished" as const,
        userId: user.id,
      })),
    );

    await expect(canReuseMockItems(prisma, user.id, now)).resolves.toBe(true);
  });

  it("keeps the latest mock's number when another mock completes between options reads", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ kind: "exam", timezone: "UTC", userId: user.id });
    const firstDate = new Date("2026-01-01T00:00:00Z");
    const secondDate = new Date("2026-01-02T00:00:00Z");

    await prisma.orm.public.MockExam.create({
      conditions: {},
      createdAt: firstDate,
      finishedAt: firstDate,
      goalId: goal.id,
      result: RESULT,
      sectionStartedAt: firstDate,
      status: "finished",
      userId: user.id,
    });

    const pending = await prisma.orm.public.MockExam.create({
      conditions: {},
      createdAt: secondDate,
      goalId: goal.id,
      sectionStartedAt: secondDate,
      status: "active",
      userId: user.id,
    });

    mockSession(user.id);

    const restore = changeDuringSnapshot(() =>
      found(
        prisma.orm.public.MockExam.where({ id: pending.id }).updateAll({
          finishedAt: secondDate,
          result: { ...RESULT, correct: 2 },
          status: "finished",
        }),
      ),
    );

    try {
      const response = await getMockOptions({ goalId: goal.id });

      expect(response.status).toBe("ready");

      expect(response.status === "ready" && response.view.lastMock).toMatchObject({
        correct: 1,
        finishedAt: firstDate.toISOString(),
        number: 1,
      });
    } finally {
      restore();
    }

    await expect(
      countRows(prisma.orm.public.MockExam.where({ goalId: goal.id, status: "finished" })),
    ).resolves.toBe(2);

    const fresh = await getMockOptions({ goalId: goal.id });

    expect(fresh.status).toBe("ready");

    expect(fresh.status === "ready" && fresh.view.lastMock).toMatchObject({
      correct: 2,
      finishedAt: secondDate.toISOString(),
      number: 2,
    });
  });
});
