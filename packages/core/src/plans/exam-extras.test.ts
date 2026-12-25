import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getPathSyllabusView } from "../view-models/syllabus/get-syllabus-view";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { EXAM_FIXTURE_DATE } from "./_test-utils/read-plan-screen";
import { createSetUpGoalPlan } from "./_test-utils/set-up-plan";
import { changeGoalPath } from "./change-goal-plan";
import { decidePathChange } from "./path/decide-path-change";
import { addDays } from "./path/plan-date";
import { parsePlanSettings } from "./path/plan-state";

describe("exam strategy", () => {
  afterEach(() => vi.useRealTimers());

  it("forgets the learner's chosen strategy on undo and keeps it when the exam date changes", async () => {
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

    const graph = {
      ...library.graph,
      extraSkills: [strategy!],
      skills: [{ ...math!, topics: ["Fractions"] }],
    };

    await createSetUpGoalPlan({ goalId: goal.id, graph });
    mockSession(user.id);

    const listItems = () =>
      db.query.planItems.findMany({
        orderBy: { position: "asc" },
        where: { kind: "lesson", planId: plan.id, status: "todo" },
      });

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

    const skillIds = [strategy!.skillId];
    const operations = [{ kind: "setExtras" as const, skillIds }];

    const edit = (changes: Parameters<typeof changeGoalPath>[0]["input"]["operations"]) =>
      changeGoalPath({ goalId: goal.id, input: { operations: changes } });

    await expect(listItems()).resolves.toMatchObject([{ skillId: math!.skillId }]);

    await expect(edit([{ kind: "setExtras", skillIds: [math!.skillId] }])).resolves.toStrictEqual({
      error: "extraUnavailable",
      status: "invalid",
    });

    const added = await edit(operations);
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

    await expect(edit(operations)).resolves.toMatchObject({ status: "applied" });
    await expect(countExtraItems()).resolves.toBe(5);

    const accepted = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
    const changes = await db.$count(tables.planChanges, eq(tables.planChanges.planId, plan.id));

    await expect(edit(operations)).resolves.toStrictEqual({
      onboardingMissions: null,
      status: "unchanged",
    });

    await expect(
      db.$count(tables.planChanges, eq(tables.planChanges.planId, plan.id)),
    ).resolves.toBe(changes);

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toStrictEqual(accepted);

    await expect(getPathSyllabusView({ goalId: goal.id })).resolves.toMatchObject({
      status: "ready",
      syllabus: {
        hasNotice: false,
        subjectCount: 1,
        subjects: [
          { name: "Math" },
          {
            extra: true,
            lessonsDone: 0,
            lessonsTotal: 5,
            name: "Exam strategy",
            preparation: null,
          },
        ],
      },
    });

    await expect(
      edit([{ kind: "setTargetDate", targetDate: "2020-09-30" }]),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(countExtraItems()).resolves.toBe(5);

    await expect(edit([{ kind: "setExtras", skillIds: [] }])).resolves.toMatchObject({
      status: "applied",
    });

    await expect(countExtraItems()).resolves.toBe(0);
  });
});
