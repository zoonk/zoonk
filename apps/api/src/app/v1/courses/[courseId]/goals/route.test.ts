import { goalContentWorkflow } from "@/workflows/goals/goal-content-workflow";
import { researchWorkflow } from "@/workflows/research/research-workflow";
import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { startCourseGoal } from "@zoonk/core/goals/start-course-goal";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { POST as startFromCourse } from "./route";

vi.mock("@zoonk/core/goals/start-course-goal", () => ({ startCourseGoal: vi.fn() }));

vi.mock("@zoonk/core/goals/get-goal-generation-id", () => ({
  getGoalGenerationId: vi.fn(async () => ({ generationId: null, status: "ready" })),
}));

vi.mock("@zoonk/core/goals/record-goal-generation", () => ({ recordGoalGeneration: vi.fn() }));

const COURSE_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190b";
const GOAL_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190c";

function startRequest(input = {}) {
  return startFromCourse(
    new NextRequest(`http://localhost/v1/courses/${COURSE_ID}/goals`, {
      body: JSON.stringify(input),
      method: "POST",
    }),
    { params: Promise.resolve({ courseId: COURSE_ID }) },
  );
}

function createdGoal(
  goal: Pick<GoalView, "examBlueprintId" | "kind"> & Partial<Pick<GoalView, "primaryCourseId">>,
) {
  vi.mocked(startCourseGoal).mockResolvedValue({
    goal: { id: GOAL_ID, primaryCourseId: COURSE_ID, ...goal } as GoalView,
    status: "created",
  });
}

describe("POST /v1/courses/{courseId}/goals", () => {
  beforeEach(() => {
    vi.mocked(start).mockImplementation(
      async (workflow) =>
        ({
          runId: Object.is(workflow, researchWorkflow) ? "wrun_research" : "wrun_goal",
        }) as Awaited<ReturnType<typeof start>>,
    );
  });

  it("accepts the learner's language and passes it to the course start", async () => {
    createdGoal({ examBlueprintId: null, kind: "learn", primaryCourseId: null });

    const response = await startRequest({ language: "pt-BR" });

    expect(response.status).toBe(201);

    expect(start).toHaveBeenCalledWith(researchWorkflow, [{ goalId: GOAL_ID }], expect.any(Object));

    expect(startCourseGoal).toHaveBeenCalledWith({
      courseId: COURSE_ID,
      input: { language: "pt" },
    });
  });

  it("reads the notice of an exam course nobody stored an exam for before writing its plan", async () => {
    createdGoal({ examBlueprintId: null, kind: "exam" });

    const response = await startRequest();
    expect(response.status).toBe(201);

    expect(start).toHaveBeenCalledWith(researchWorkflow, [{ goalId: GOAL_ID }], {
      experimental_hook: { token: `research-goal:${GOAL_ID}` },
    });

    expect(start).toHaveBeenCalledWith(
      goalContentWorkflow,
      [expect.objectContaining({ goalId: GOAL_ID, researchId: "wrun_research" })],
      { experimental_hook: { token: `goal-content:${GOAL_ID}` } },
    );
  });

  it.each([
    ["an exam course with its stored exam", { examBlueprintId: GOAL_ID, kind: "exam" as const }],
    ["a learn course", { examBlueprintId: null, kind: "learn" as const }],
  ])("starts only the plan's run for %s", async (_label, goal) => {
    createdGoal(goal);

    await startRequest();

    expect(start).toHaveBeenCalledExactlyOnceWith(
      goalContentWorkflow,
      [expect.objectContaining({ goalId: GOAL_ID, researchId: null })],
      { experimental_hook: { token: `goal-content:${GOAL_ID}` } },
    );
  });
});
