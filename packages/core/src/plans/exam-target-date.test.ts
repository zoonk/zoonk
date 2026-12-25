import { db, foundRow, jsonAt } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { examEdition } from "./_test-utils/exam-edition";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";

/** A Monday in 2020, before the learning events other tests write. */
const NOW = new Date("2020-09-28T12:00:00Z");
const TODAY = "2020-09-28";

async function planExamGoal({
  days,
  examMonth = null,
}: {
  days: string[];
  examMonth?: number | null;
}): Promise<{ goalId: string; targetDate: string | null }> {
  const [user, blueprint, library] = await Promise.all([
    userFixture(),
    examBlueprintFixture({ edition: examEdition({ days }) }),
    planLibraryFixture({ skills: [{ lessons: 1 }] }),
  ]);

  const { goal } = await unplannedGoalFixture({
    details: { examMonth, examName: "Test Exam", examYear: 2020 },
    examBlueprintId: blueprint.id,
    kind: "exam",
    settings: { startDate: TODAY },
    userId: user.id,
  });

  mockSession(user.id);
  await createGoalPath({ goalId: goal.id, graph: library.graph });

  const planned = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
  return { goalId: goal.id, targetDate: planned.targetDate?.toISOString().slice(0, 10) ?? null };
}

function findNoticeProposals(goalId: string) {
  return db.query.planChanges.findMany({
    where: {
      RAW: (row) => jsonAt(row.payload, ["source"]).eq("notice"),
      plan: { goalId },
      status: "proposed",
    },
  });
}

describe("the date an exam plan counts down to", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date(`${TODAY}T00:00:00Z`),
      currentInstant: NOW,
      timeZone: "UTC",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is the first exam day of the notice for the year the learner named", async () => {
    const planned = await planExamGoal({ days: ["2020-11-08", "2020-11-15"] });

    expect(planned.targetDate).toBe("2020-11-08");
  });

  it("follows the notice's day when it's in the month the learner named", async () => {
    const planned = await planExamGoal({ days: ["2020-11-08"], examMonth: 11 });

    expect(planned.targetDate).toBe("2020-11-08");
    await expect(findNoticeProposals(planned.goalId)).resolves.toStrictEqual([]);
  });
});
