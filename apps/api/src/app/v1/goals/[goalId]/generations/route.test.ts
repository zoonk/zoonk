import { goalContentWorkflow } from "@/workflows/goals/goal-content-workflow";
import { rebuildGoalCurriculumWorkflow } from "@/workflows/goals/rebuild-goal-curriculum-workflow";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { POST as startGeneration } from "./route";

const account = vi.hoisted(() => vi.fn());

vi.mock("@zoonk/auth/session-reader", () => ({ sessionReader: { api: { getSession: account } } }));

function mockSession(userId: string) {
  vi.mocked(headers).mockResolvedValue(new Headers({ host: "api.zoonk.com" }));
  account.mockResolvedValue({ user: { id: userId } });
}

function startRequest(goalId: string) {
  return startGeneration(
    new NextRequest(`http://localhost/v1/goals/${goalId}/generations`, { method: "POST" }),
    { params: Promise.resolve({ goalId }) },
  );
}

describe("POST /v1/goals/{goalId}/generations", () => {
  it("resumes a healthy saved graph without buying a rebuild", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ generationRunId: "wrun_first", userId: user.id });
    const skill = await skillFixture();

    await planFixture({ goalId: goal.id, graph: { skills: plannedSkills([skill]) } });

    mockSession(user.id);

    const response = await startRequest(goal.id);

    expect(response.status).toBe(202);
    expect(vi.mocked(start).mock.calls[0]?.[0]).toBe(goalContentWorkflow);

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );
  });

  it("retries a failed rebuild whose graph was never saved", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      generationRunId: "failed-rebuild",
      planRevealedAt: null,
      userId: user.id,
    });

    await planFixture({ buildFailedAt: new Date(), goalId: goal.id });
    mockSession(user.id);

    await db
      .insert(tables.followUps)
      .values({
        failedAt: new Date(),
        input: { goalId: goal.id },
        key: goal.id,
        kind: "rebuildGoalCurriculum",
        userId: user.id,
      });

    const response = await startRequest(goal.id);

    expect(response.status).toBe(202);
    expect(vi.mocked(start).mock.calls[0]?.[0]).toBe(rebuildGoalCurriculumWorkflow);
  });

  it("does not replace a newer retry's run with a delayed HTTP receipt", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ generationRunId: "wrun_old", userId: user.id });
    mockSession(user.id);

    vi.mocked(start).mockImplementationOnce(async () => {
      await db
        .update(tables.goals)
        .set({ generationRunId: "wrun_newer" })
        .where(eq(tables.goals.id, goal.id));

      return { runId: "wrun_delayed" } as Awaited<ReturnType<typeof start>>;
    });

    const response = await startRequest(goal.id);

    expect(response.status).toBe(202);

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    expect(saved.generationRunId).toBe("wrun_newer");
  });

  it("keeps the goal on the run that finished the rebuild a late retry asked for", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ generationRunId: "wrun_owner", userId: user.id });
    await planFixture({ goalId: goal.id });
    mockSession(user.id);

    const owed = foundRow(
      await db
        .insert(tables.followUps)
        .values({
          input: { goalId: goal.id },
          key: goal.id,
          kind: "rebuildGoalCurriculum",
          userId: user.id,
        })
        .returning(),
    );

    vi.mocked(start).mockImplementationOnce(async () => {
      await db.delete(tables.followUps).where(eq(tables.followUps.id, owed.id));
      return { runId: "wrun_late" } as Awaited<ReturnType<typeof start>>;
    });

    const response = await startRequest(goal.id);

    expect(response.status).toBe(202);
    expect(vi.mocked(start).mock.calls[0]?.[0]).toBe(rebuildGoalCurriculumWorkflow);

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    expect(saved.generationRunId).toBe("wrun_owner");
  });

  it.each([true, false])(
    "preserves a workflow failure recorded before its start receipt (same run: %s)",
    async (sameRun) => {
      const user = await userFixture();
      const goal = await goalFixture({ generationRunId: "wrun_owner", userId: user.id });
      const failedAt = new Date("2026-10-15T18:00:00Z");
      const plan = await planFixture({ buildFailedAt: failedAt, goalId: goal.id });
      mockSession(user.id);

      vi.mocked(start).mockResolvedValue({
        runId: sameRun ? "wrun_owner" : "wrun_joiner",
      } as Awaited<ReturnType<typeof start>>);

      const response = await startRequest(goal.id);

      expect(response.status).toBe(202);

      const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

      expect(saved.buildFailedAt).toStrictEqual(failedAt);
    },
  );

  it.each([
    ["curriculum", "learn" as const],
    ["explanation", "explain" as const],
  ])("saves the started %s run on the goal before answering", async (_label, kind) => {
    const user = await userFixture();
    const goal = await goalFixture({ kind, userId: user.id });
    mockSession(user.id);

    vi.mocked(start).mockResolvedValue({ runId: `wrun_${goal.id}` } as Awaited<
      ReturnType<typeof start>
    >);

    const response = await startRequest(goal.id);

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toMatchObject({ generationId: `wrun_${goal.id}` });

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    expect(saved.generationRunId).toBe(`wrun_${goal.id}`);
  });
});
