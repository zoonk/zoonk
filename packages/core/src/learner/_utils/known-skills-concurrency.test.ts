import { db, eq, foundRow, tables } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mockSession } from "../../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../../plans/_test-utils/plan-library";
import { isPlanSetupTaskOwed } from "../../plans/_utils/plan-setup-tasks";
import * as announcement from "../../plans/announce-tested-out-items";
import { createGoalPath } from "../../plans/create-goal-plan";
import { runPlanSetupTask } from "../../plans/plan-setup";
import { placementItemBank } from "../_test-utils/placement-tap-items";
import * as knownSkills from "./known-skills";

const TODAY = "2020-09-28";

async function placedGoal() {
  freezeClock();
  vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));

  const user = await userFixture();
  const library = await planLibraryFixture({ skills: [{ lessons: 2 }, { lessons: 1 }] });

  const { goal, plan } = await unplannedGoalFixture({
    details: { answered: ["level", "placement"], level: "intermediate" },
    settings: { startDate: TODAY },
    userId: user.id,
  });

  await Promise.all(
    (["beginner", "intermediate"] as const).map((level, index) =>
      db
        .update(tables.skills)
        .set({ level })
        .where(eq(tables.skills.id, foundRow(library.skills[index]).id))
        .returning()
        .then(foundRow),
    ),
  );

  const skillId = library.skills[0]?.id ?? "";
  const [bank] = await placementItemBank([skillId]);

  await Promise.all(
    bank!.map(({ answer, item }) =>
      attemptFixture({ answer, itemId: item.id, skillId, userId: user.id }),
    ),
  );

  mockSession(user.id);
  await createGoalPath({ goalId: goal.id, graph: library.graph });

  return { goalId: goal.id, planId: plan.id };
}

function holdPlacementReads(count: number) {
  const markKnown = knownSkills.markSkillsKnown;
  const reached = Promise.withResolvers<null>();
  let waiting = 0;

  const reads = vi.spyOn(knownSkills, "markSkillsKnown").mockImplementation(async (input) => {
    waiting += 1;

    if (waiting === count) {
      reads.mockRestore();
      reached.resolve(null);
    }

    await reached.promise;
    return markKnown(input);
  });
}

function holdNextAnnouncement() {
  const announce = announcement.announceTestedOutItems;
  const released = Promise.withResolvers<null>();

  const held = vi
    .spyOn(announcement, "announceTestedOutItems")
    .mockImplementationOnce(async (input) => {
      await released.promise;
      return announce(input);
    });

  return () => {
    released.resolve(null);
    held.mockRestore();
  };
}

describe("test-outs from the same read of the plan", () => {
  it("announce a new plan's placement once, with the task's end", async () => {
    const { goalId, planId } = await placedGoal();
    const run = () => runPlanSetupTask({ goalId, task: "placement" });
    holdPlacementReads(2);
    const release = holdNextAnnouncement();

    try {
      const runs = [run(), run()];
      await Promise.race(runs);

      await expect(isPlanSetupTaskOwed({ goalId, task: "placement" })).resolves.toBe(false);

      release();
      await Promise.all(runs);
    } finally {
      release();
    }

    const [testedOut, announced] = await Promise.all([
      db.query.planItems.findMany({
        columns: { id: true },
        where: { planId, status: "testedOut" },
      }),
      db.query.planChanges.findMany({ where: { kind: "testedOut", planId } }),
    ]);

    expect(testedOut).toHaveLength(2);
    expect(announced).toHaveLength(1);

    expect(announced[0]?.payload).toMatchObject({
      planItemIds: expect.arrayContaining(testedOut.map((item) => item.id)),
    });
  });
});
