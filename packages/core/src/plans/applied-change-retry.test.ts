import { db, foundRow, matching, tables } from "@zoonk/db";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { createPathGoals } from "../goals/create-goals";
import { markPlansChanged } from "../learner/_utils/mark-learner-changed";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { seenQuote } from "./_test-utils/seen-quote";
import * as planContext from "./_utils/plan-context";
import { changeGoalPath } from "./change-goal-plan";
import { createGoalPath } from "./create-goal-plan";
import * as replan from "./path/commit-path";
import { decidePathChange } from "./path/decide-path-change";
import { proposePathChange } from "./path/edit-path";
import { refreshGoalPath } from "./refresh-goal-path";

/** A Sunday in 2020, before the learning events other tests write, which estimates read. */
const SUNDAY = new Date("2020-09-27T12:00:00Z");

const TIGHT = new Date("2020-10-16T00:00:00Z");

async function setup({ refresh = true }: { refresh?: boolean } = {}) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["Basics", "Projects"],
    skills: [
      { lessons: 4, round: 0 },
      { lessons: 0, round: 0, size: 10 },
      { area: "Projects", lessons: 6, round: 1 },
      { area: "Projects", lessons: 0, round: 1, size: 5 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    settings: { startDate: "2020-09-27" },
    targetDate: TIGHT,
    timezone: "UTC",
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  const outline = async ({ count, minutes, skill }: Record<string, number>) => {
    const spec = library.graph.skills[skill ?? 0];
    const chapterId = library.chapters[spec?.round ?? 0]?.id ?? "";

    await Promise.all(
      Array.from({ length: count ?? 0 }, async (_, index) => {
        const lesson = await libraryLessonFixture({
          estimatedMinutes: minutes,
          homeChapterId: chapterId,
          title: `Outlined ${skill}.${index} ${crypto.randomUUID()}`,
        });

        await Promise.all([
          chapterLessonFixture({ chapterId, lessonId: lesson.id, position: 500 + index }),
          lessonSkillFixture({ lessonId: lesson.id, skillId: spec?.skillId ?? "" }),
        ]);
      }),
    );
  };

  await outline({ count: 10, minutes: 1, skill: 1 });
  await outline({ count: 5, minutes: 8, skill: 3 });

  if (refresh) {
    await refreshGoalPath({ goalId: goal.id });
  }

  return { goal, library, plan };
}

function markAfterPlanWrite(planId: string) {
  const commit = replan.commitPath;

  return vi.spyOn(replan, "commitPath").mockImplementationOnce(async (input) => {
    const changeId = await commit(input);
    await db.transaction((tx) => markPlansChanged(tx, { planIds: [planId] }));
    return changeId;
  });
}

function readPlan(planId: string) {
  return db.query.plans
    .findFirst({ columns: { graph: true, settings: true }, where: { id: planId } })
    .then(foundRow);
}

describe("a plan write when another write lands right after it commits", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SUNDAY);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("saves one edit with Undo while other goals are being created", async () => {
    const { goal, plan } = await setup();
    const commit = replan.commitPath;

    // Land a real goal start between the edit's read and its write on each attempt.
    vi.spyOn(replan, "commitPath").mockImplementation(async (input) => {
      const created = await createPathGoals({
        goals: [{ kind: "learn", language: "en", prompt: "Astronomy", title: "Astronomy" }],
      });

      expect(created.status).toBe("created");

      return commit(input);
    });

    const result = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ areas: ["Projects"], kind: "skipAreas" }] },
    });

    expect(result).toMatchObject({ change: { canUndo: true }, status: "applied" });

    await expect(
      db.$count(
        tables.planChanges,
        matching.planChanges({ kind: "edited", planId: plan.id, status: "applied" }),
      ),
    ).resolves.toBe(1);
  });

  it("applies the learner's change once, and its Undo puts the plan back", async () => {
    const { goal, plan } = await setup();
    const before = await readPlan(plan.id);
    const marked = markAfterPlanWrite(plan.id);

    const result = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ areas: ["Projects"], kind: "skipAreas" }], timeZone: "UTC" },
    });

    expect(marked).toHaveBeenCalledOnce();

    const applied = await db.query.planChanges.findMany({
      where: { kind: "edited", planId: plan.id, status: "applied" },
      with: { snapshot: true },
    });

    expect(applied).toHaveLength(1);

    const [change] = applied;

    expect(change?.snapshot).not.toBeNull();
    expect(result).toMatchObject({ change: { canUndo: true, id: change?.id }, status: "applied" });

    await expect(
      decidePathChange({
        changeId: change?.id ?? "",
        decision: { status: "undone", timeZone: "UTC" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { id: change?.id, status: "undone" }, status: "updated" });

    await expect(readPlan(plan.id)).resolves.toStrictEqual(before);
  });

  it("answers a proposal the learner applied as applied", async () => {
    const { goal, plan } = await setup();

    const proposed = await proposePathChange({
      goalId: goal.id,
      operations: [{ areas: ["Projects"], kind: "skipAreas" }],
      reason: "Less of Projects for now.",
      source: "buddy",
    });

    if (proposed.status !== "proposed") {
      throw new Error(`Expected a proposal, got ${proposed.status}`);
    }

    const proposal = { id: proposed.changeId };
    const marked = markAfterPlanWrite(plan.id);

    const result = await decidePathChange({
      changeId: proposal.id,
      decision: { quote: await seenQuote(proposal.id), status: "applied", timeZone: "UTC" },
      goalId: goal.id,
    });

    expect(marked).toHaveBeenCalledOnce();

    expect(result).toMatchObject({
      change: { canUndo: true, id: proposal.id, status: "applied" },
      status: "updated",
    });
  });

  it("refreshes the plan once", async () => {
    const { goal, plan } = await setup({ refresh: false });
    const marked = markAfterPlanWrite(plan.id);
    const loads = vi.spyOn(planContext, "loadPlanContext");

    await expect(refreshGoalPath({ goalId: goal.id })).resolves.toStrictEqual({
      status: "refreshed",
    });

    expect(marked).toHaveBeenCalledOnce();
    expect(loads).toHaveBeenCalledOnce();
  });
});
