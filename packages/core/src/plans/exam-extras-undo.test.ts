import { db, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addDays } from "@zoonk/utils/calendar-day";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { EXAM_FIXTURE_DATE } from "./_test-utils/read-plan-screen";
import { createSetUpGoalPlan } from "./_test-utils/set-up-plan";
import { changeGoalPath } from "./change-goal-plan";
import { decidePathChange } from "./path/decide-path-change";
import { parsePlanSettings } from "./path/plan-state";

describe("undoing added exam strategy", () => {
  afterEach(() => vi.useRealTimers());

  it("takes its lessons out, forgets the choice and offers it again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(EXAM_FIXTURE_DATE);

    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({
        skills: [
          { area: "Math", lessons: 1 },
          { area: "Exam strategy", lessons: 5 },
        ],
      }),
    ]);

    const [math, strategy] = library.graph.skills;

    const { goal, plan } = await unplannedGoalFixture({
      details: { placementDeclined: true },
      kind: "exam",
      settings: { startDate: "2020-09-29" },
      targetDate: addDays(new Date("2020-09-29"), 6),
      timezone: "UTC",
      userId: user.id,
    });

    await createSetUpGoalPlan({
      goalId: goal.id,
      graph: {
        ...library.graph,
        extraSkills: [strategy!],
        skills: [{ ...math!, topics: ["Fractions"] }],
      },
    });

    mockSession(user.id);

    const countExtraItems = () =>
      db.$count(
        tables.planItems,
        matching.planItems({
          kind: "lesson",
          planId: plan.id,
          skillId: strategy!.skillId,
          status: "todo",
        }),
      );

    const operations = [{ kind: "setExtras" as const, skillIds: [strategy!.skillId] }];
    const added = await changeGoalPath({ goalId: goal.id, input: { operations } });
    const change = added.status === "applied" ? added.change : null;

    await expect(countExtraItems()).resolves.toBe(5);

    await expect(
      decidePathChange({
        changeId: change?.id ?? "",
        decision: { status: "undone" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(countExtraItems()).resolves.toBe(0);

    const undone = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(parsePlanSettings(undone.settings).extras ?? []).toStrictEqual([]);
  });
});
