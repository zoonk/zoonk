import { createPathGoals } from "@zoonk/core/goals/create-goals";
import { createGoalPath } from "@zoonk/core/plans/create-goal-plan";
import { getPathLink } from "@zoonk/core/plans/get-plan-link";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { mockSession } from "../../../../../packages/core/src/_test-utils/mock-session";
import {
  planLibraryFixture,
  unplannedGoalFixture,
} from "../../../../../packages/core/src/plans/_test-utils/plan-library";
import { POST as startCopy } from "../../app/v1/plan-links/[planId]/goals/route";
import { startGoalWork } from "../../lib/goal-content";
import { getStartMock } from "../_test-utils/start-mock";
import { goalContentWorkflow } from "../goals/goal-content-workflow";
import { researchWorkflow } from "../research/research-workflow";
import { followUpsWorkflow } from "./follow-ups-workflow";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

describe("A new goal’s preparation", () => {
  it("keeps a shared copy through a failed start and follows the recovered run from another visit", async () => {
    const [owner, visitor, course, library] = await Promise.all([
      userFixture(),
      userFixture(),
      courseFixture(),
      planLibraryFixture({ skills: [{ lessons: 2 }] }),
    ]);

    const source = await unplannedGoalFixture({ primaryCourseId: course.id, userId: owner.id });
    await createGoalPath({ goalId: source.goal.id, graph: library.graph });
    const planId = source.plan.id;

    const copy = () =>
      startCopy(
        new NextRequest(`http://localhost/v1/plan-links/${planId}/goals`, {
          body: JSON.stringify({ timeZone: "UTC" }),
          method: "POST",
        }),
        { params: Promise.resolve({ planId }) },
      );

    mockSession(visitor.id);
    vi.mocked(start).mockRejectedValueOnce(new Error("scheduling unavailable"));
    const response = await copy();

    expect(response.status).toBe(201);

    const { id: goalId } = await prisma.goal.findFirstOrThrow({ where: { userId: visitor.id } });

    await expect(getPathOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: { generationId: null, planReadiness: { ready: false } },
    });

    await expect(getPathLink(planId)).resolves.toMatchObject({ copyGoalId: goalId, owner: null });

    mockSession(null);
    await followUpsWorkflow({ userId: visitor.id });

    expect(start).toHaveBeenLastCalledWith(
      goalContentWorkflow,
      [expect.objectContaining({ goalId, researchId: null })],
      { hook: { token: `goal-content:${goalId}` } },
    );

    mockSession(visitor.id);

    await expect(getPathOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: { generationId: "started-run" },
    });

    await expect(copy()).resolves.toMatchObject({ status: 200 });
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("lays out the saved public outline after an interruption at the copy's commit", async () => {
    const [visitor, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ lessons: 2 }] }),
    ]);

    mockSession(visitor.id);

    const created = await createPathGoals(
      { goals: [{ kind: "learn", language: "en", prompt: "Markets", title: "Markets" }] },
      {
        keptReading: { subjectIsDiscipline: false },
        linkedPlan: { audience: null, graph: library.graph, planId: crypto.randomUUID() },
      },
    );

    if (created.status !== "created" || !created.goals[0]) {
      throw new Error("Expected a shared copy");
    }

    const goalId = created.goals[0].id;
    const read = () => prisma.plan.findUniqueOrThrow({ where: { goalId } });

    await expect(read()).resolves.toMatchObject({ inputsKey: null, setupTasks: ["placement"] });

    mockSession(null);
    await followUpsWorkflow({ userId: visitor.id });

    await expect(read()).resolves.toMatchObject({
      graph: { skills: library.graph.skills },
      inputsKey: expect.any(String),
    });

    expect(start).toHaveBeenCalledExactlyOnceWith(
      goalContentWorkflow,
      [expect.objectContaining({ goalId, researchId: null })],
      { hook: { token: `goal-content:${goalId}` } },
    );
  });

  it("returns the research run and recovers only the curriculum when scheduling it fails", async () => {
    const { id: userId } = await userFixture();
    mockSession(userId);

    await createPathGoals({
      goals: [{ kind: "learn", language: "en", prompt: "Markets", title: "Markets" }],
    });

    const { id: goalId } = await prisma.goal.findFirstOrThrow({ where: { userId } });
    mockSession(null);

    vi.mocked(start).mockImplementation(async (workflow) => {
      if (Object.is(workflow, goalContentWorkflow)) {
        throw new Error("scheduling unavailable");
      }

      return { runId: "research" } as Awaited<ReturnType<typeof start>>;
    });

    await expect(startGoalWork([{ id: goalId, kind: "learn" }])).resolves.toStrictEqual({
      generations: [],
      research: [{ goalId, researchId: "research" }],
    });

    await expect(followUpsWorkflow({ userId })).rejects.toThrow("scheduling unavailable");

    await expect(prisma.followUp.count({ where: { kind: "prepareGoal", userId } })).resolves.toBe(
      1,
    );

    vi.mocked(start).mockResolvedValue({ runId: "curriculum" } as Awaited<
      ReturnType<typeof start>
    >);

    await followUpsWorkflow({ userId });
    await followUpsWorkflow({ userId });

    expect(vi.mocked(start).mock.calls.map(([workflow]) => workflow)).toStrictEqual([
      researchWorkflow,
      goalContentWorkflow,
      goalContentWorkflow,
      goalContentWorkflow,
    ]);

    expect(start).toHaveBeenLastCalledWith(
      goalContentWorkflow,
      [expect.objectContaining({ goalId, researchId: "research" })],
      { hook: { token: `goal-content:${goalId}` } },
    );

    await expect(prisma.followUp.count({ where: { kind: "prepareGoal", userId } })).resolves.toBe(
      0,
    );

    await expect(prisma.goal.findUnique({ where: { id: goalId } })).resolves.toMatchObject({
      generationRunId: "curriculum",
      researchRunId: "research",
    });
  });

  it("joins the same live run when an immediate retry overlaps durable recovery", async () => {
    const { id: userId } = await userFixture();
    mockSession(userId);

    const created = await createPathGoals({
      goals: [{ kind: "explain", language: "en", prompt: "Why are tides high?", title: "Tides" }],
    });

    if (created.status !== "created" || !created.goals[0]) {
      throw new Error("Expected an explanation goal");
    }

    const goal = created.goals[0];
    const first = Promise.withResolvers<boolean>();
    const joined = Promise.withResolvers<boolean>();

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as unknown as ReturnType<typeof getRun>);

    getStartMock()
      .mockImplementationOnce(async () => {
        first.resolve(true);
        await joined.promise;
        return { runId: "one-run" } as never;
      })
      .mockImplementationOnce(async (_workflow, _args, options) => {
        joined.resolve(true);
        throw new HookConflictError(options?.hook?.token ?? "", "one-run");
      });

    const immediate = startGoalWork([goal]);
    await first.promise;
    await followUpsWorkflow({ userId });

    await expect(immediate).resolves.toMatchObject({
      generations: [{ generationId: "one-run", goalId: goal.id, kind: "explanation" }],
    });

    await startGoalWork([goal]);

    expect(start).toHaveBeenCalledTimes(2);
    expect(getStartMock().mock.calls[0]?.[2]).toStrictEqual(getStartMock().mock.calls[1]?.[2]);

    await expect(prisma.followUp.count({ where: { kind: "prepareGoal", userId } })).resolves.toBe(
      0,
    );

    await expect(prisma.goal.findUnique({ where: { id: goal.id } })).resolves.toMatchObject({
      generationRunId: "one-run",
    });
  });
});
