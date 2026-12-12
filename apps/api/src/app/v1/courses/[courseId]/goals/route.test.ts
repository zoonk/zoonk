import { goalContentWorkflow } from "@/workflows/goals/goal-content-workflow";
import { researchWorkflow } from "@/workflows/research/research-workflow";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { mockSession } from "../../../../../../../../packages/core/src/_test-utils/mock-session";
import { POST as startFromCourse } from "./route";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

async function startRequest(format: "core" | "exam", stored = false) {
  const [user, course] = await Promise.all([
    userFixture(),
    courseFixture({ format, isPublished: true, visibility: "public" }),
  ]);

  if (stored) {
    const blueprint = await examBlueprintFixture();

    await prisma.examSkillGraph.create({
      data: {
        examBlueprintId: blueprint.id,
        generatedAt: new Date(),
        graph: {},
        language: blueprint.language,
        model: "test",
        primaryCourseId: course.id,
        promptVersion: "test",
        runId: crypto.randomUUID(),
      },
    });
  }

  mockSession(user.id);

  const response = await startFromCourse(
    new NextRequest(`http://localhost/v1/courses/${course.id}/goals`, {
      body: JSON.stringify({}),
      method: "POST",
    }),
    { params: Promise.resolve({ courseId: course.id }) },
  );

  expect(response.status).toBe(201);

  const goal = await prisma.goal.findFirstOrThrow({ where: { userId: user.id } });

  return goal.id;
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

  it("reads the notice of an exam course nobody stored an exam for before writing its plan", async () => {
    const goalId = await startRequest("exam");

    expect(start).toHaveBeenCalledWith(researchWorkflow, [{ goalId }], {
      hook: { token: `research-goal:${goalId}` },
    });

    expect(start).toHaveBeenCalledWith(
      goalContentWorkflow,
      [expect.objectContaining({ goalId, researchId: "wrun_research" })],
      { hook: { token: `goal-content:${goalId}` } },
    );
  });

  it.each([
    ["an exam course with its stored exam", "exam" as const],
    ["a learn course", "core" as const],
  ])("starts only the plan's run for %s", async (_label, format) => {
    const goalId = await startRequest(format, format === "exam");

    expect(start).toHaveBeenCalledExactlyOnceWith(
      goalContentWorkflow,
      [expect.objectContaining({ goalId, researchId: null })],
      { hook: { token: `goal-content:${goalId}` } },
    );
  });
});
