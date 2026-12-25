import { db, foundRow } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, describe, expect, it, vi } from "vitest";
import { keepRequestReads } from "../../_test-utils/keep-request-reads";
import { mockSession } from "../../_test-utils/mock-session";
import * as planContext from "../../plans/_utils/plan-context";
import { loadPlanSnapshot } from "../../plans/_utils/restore-plan";
import { getGoalPath } from "../../plans/get-goal-plan";
import { decidePathChange } from "../../plans/path/decide-path-change";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { refreshTestedOutPlan } from "../../plans/refresh-tested-out-plan";
import { learnerGoalFixture } from "../_test-utils/learner-goal";
import { placementItemBank } from "../_test-utils/placement-tap-items";
import * as savedPlan from "../facts/saved-plan";
import { answerPlacementQuestion } from "./answer-placement-question";
import { finishGoalPlacement } from "./finish-goal-placement";
import { startPlacementSitting } from "./start-placement-sitting";

async function readLessons(goalId: string) {
  const { graph, items } = foundRow(
    await db.query.plans.findFirst({
      where: { goalId },
      with: {
        items: {
          columns: { lessonId: true, skillId: true, stage: true, status: true },
          orderBy: { position: "asc" },
          where: { kind: "lesson" },
        },
      },
    }),
  );

  return { graph: parsePlanGraph(graph), items };
}

async function finishPart({
  goalId,
  length,
  skillIds,
}: {
  goalId: string;
  length: "quick" | "wholeCourse";
  skillIds: string[];
}) {
  const bank = await placementItemBank(skillIds);
  const answers = new Map(bank.flat().map(({ answer, item }) => [item.id, answer]));
  const started = await startPlacementSitting({ goalId, input: { length } });

  if (started.status !== "ready" || !started.placement.attempt) {
    throw new Error("Expected a saved placement attempt");
  }

  const { id: attemptId, part } = started.placement.attempt;

  const answerNext = async (itemId: string | undefined, remaining: number): Promise<void> => {
    if (remaining === 0 || !itemId) {
      return;
    }

    const answer = itemId && answers.get(itemId);

    if (!itemId || !answer) {
      throw new Error("Expected the next question from the bank");
    }

    const result = await answerPlacementQuestion({
      goalId,
      input: { answer, attemptId, durationMs: 1000, itemId, part },
    });

    if (result.status !== "ready") {
      throw new Error(`Answer returned ${result.status}`);
    }

    await answerNext(result.placement.next?.itemId, remaining - 1);
  };

  await answerNext(started.placement.next?.itemId, 8);
  return finishGoalPlacement({ goalId, input: { attemptId, part } });
}

describe("placement Undo restores the plan", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps Undo on the Plan when the follow-up commits during the render", async () => {
    const user = await userFixture();

    const { goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      rounds: [3, 2],
      userId: user.id,
    });

    mockSession(user.id);

    const finished = await finishPart({
      goalId: goal.id,
      length: "quick",
      skillIds: skills.map(({ id }) => id),
    });

    if (finished.status !== "ready" || !finished.completion.changeId) {
      throw new Error("Expected a finish that skips lessons and offers Undo");
    }

    const { changeId } = finished.completion;
    const { readSavedPlan } = savedPlan;
    // Vitest runs private reads uncached. Hold the real plan read as Next does for a render.
    vi.spyOn(savedPlan, "readSavedPlan").mockImplementation(
      keepRequestReads(async (userId, goalId) => {
        const plan = await readSavedPlan(userId, goalId);

        if (!plan) {
          throw new Error("Expected the plan saved by the test");
        }

        await refreshTestedOutPlan({ goalId, userId });

        const change = foundRow(await db.query.planChanges.findFirst({ where: { id: changeId } }));

        expect(change.payload).toMatchObject({
          testOutRescheduled: true,
          versionAfter: plan.version + 1,
        });

        return plan;
      }),
    );

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { changes: [expect.objectContaining({ canUndo: true, id: changeId })] },
      status: "ready",
    });
  });

  it.each([
    { length: "quick", surface: "result" },
    { length: "wholeCourse", surface: "result" },
  ] as const)("restores every stage after $length Undo from $surface", async (scenario) => {
    const user = await userFixture();

    const { goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      rounds: [3, 2],
      userId: user.id,
    });

    await refreshGoalPath({ goalId: goal.id });
    mockSession(user.id);

    const before = await readLessons(goal.id);

    const finished = await finishPart({
      goalId: goal.id,
      length: scenario.length,
      skillIds: skills.map(({ id }) => id),
    });

    if (finished.status !== "ready" || !finished.completion.changeId) {
      throw new Error("Expected a finish that skips lessons and offers Undo");
    }

    expect(finished.completion.lessonsSkipped).toBeGreaterThan(0);

    expect(finished.completion).toMatchObject({ attempt: null, finish: { end: "found" } });

    await refreshTestedOutPlan({ goalId: goal.id, userId: user.id });

    await expect(loadPlanSnapshot(finished.completion.changeId)).resolves.toMatchObject({
      state: { graph: before.graph },
    });

    await expect(
      decidePathChange({
        changeId: finished.completion.changeId,
        decision: { status: "undone" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(readLessons(goal.id)).resolves.toStrictEqual(before);
  });

  it("undoes when the finish's reschedule lands while Undo reads the plan", async () => {
    const user = await userFixture();

    const { goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      rounds: [3],
      userId: user.id,
    });

    mockSession(user.id);
    const before = await readLessons(goal.id);

    const finished = await finishPart({
      goalId: goal.id,
      length: "quick",
      skillIds: skills.map(({ id }) => id),
    });

    if (finished.status !== "ready" || !finished.completion.changeId) {
      throw new Error("Expected a finish that skips lessons and offers Undo");
    }

    // A commit between two of Undo's reads can't be timed from outside: once Undo has read the
    // plan's version, the reschedule the finish owes commits before Undo reads the rest.
    const readContext = planContext.loadPlanContext;
    const landed = { done: false };

    vi.spyOn(planContext, "loadPlanContext").mockImplementationOnce(async (input) => {
      landed.done = true;
      await refreshTestedOutPlan({ goalId: goal.id, userId: user.id });
      return readContext(input);
    });

    await expect(
      decidePathChange({
        changeId: finished.completion.changeId,
        decision: { status: "undone" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    expect(landed.done).toBe(true);
    await expect(readLessons(goal.id)).resolves.toStrictEqual(before);
  });
});
