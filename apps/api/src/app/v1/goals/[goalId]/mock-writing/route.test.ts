import { db, eq, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../../../../packages/core/src/_test-utils/mock-session";
import { getHookByToken, getRun } from "../../../../../../mocks/workflow-api";
import { GET as readMockWriting } from "./route";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

const DAY_1 = { area: null, day: 1, kind: "full" } as const;
const DAY_1_PAPER = JSON.stringify(["full", 1, null]);

async function owedMockGoal() {
  const user = await userFixture();

  const goal = await goalFixture({
    kind: "exam",
    requestedMock: { papers: [DAY_1_PAPER], shape: DAY_1 },
    userId: user.id,
  });

  await db
    .insert(tables.followUps)
    .values({
      input: { examBlueprintId: null, goalId: goal.id, later: false, paper: DAY_1_PAPER },
      key: goal.id,
      kind: "prepareMockSupply",
      userId: user.id,
    });

  mockSession(user.id);
  return goal.id;
}

async function readWriting(goalId: string, query = "") {
  const response = await readMockWriting(
    new NextRequest(`http://localhost/v1/goals/${goalId}/mock-writing${query}`),
    { params: Promise.resolve({ goalId }) },
  );

  return { body: await response.json(), status: response.status };
}

describe("GET mock writing", () => {
  it("keeps a planned wait on its own stream when the chooser asks for another paper", async () => {
    const goalId = await owedMockGoal();
    const planned = JSON.stringify(["full", 2, null]);

    await db
      .update(tables.goals)
      .set({ requestedMock: { papers: [planned, DAY_1_PAPER], planned, shape: DAY_1 } })
      .where(eq(tables.goals.id, goalId));

    await expect(readWriting(goalId, "?source=plan")).resolves.toMatchObject({
      body: { status: "none" },
    });

    await expect(readWriting(goalId)).resolves.toMatchObject({ body: { status: "starting" } });

    vi.mocked(getHookByToken).mockResolvedValue({ runId: "supply" });

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    });

    await expect(readWriting(goalId, "?source=plan")).resolves.toMatchObject({
      body: {
        generationId: "supply",
        namespace: `mock-paper:${goalId}:${planned}`,
        status: "writing",
      },
    });

    await expect(readWriting(goalId)).resolves.toMatchObject({
      body: {
        generationId: "supply",
        namespace: `mock-paper:${goalId}:${DAY_1_PAPER}`,
        status: "writing",
      },
    });
  });

  it("keeps polling when the writer lookup fails, without opening an issue", async () => {
    const goalId = await owedMockGoal();
    const sent = recordFailureReports();

    vi.mocked(getHookByToken).mockRejectedValueOnce(new Error("Workflow storage unavailable"));

    await expect(readWriting(goalId)).resolves.toStrictEqual({
      body: { generationId: null, namespace: null, status: "starting" },
      status: 200,
    });

    expect(sent).toStrictEqual([]);
  });

  it("keeps polling when the writer lookup fails and nothing is owed, since a run may still write", async () => {
    const goalId = await owedMockGoal();
    await db.delete(tables.followUps).where(eq(tables.followUps.key, goalId));

    vi.mocked(getHookByToken).mockRejectedValueOnce(new Error("Workflow storage unavailable"));

    await expect(readWriting(goalId)).resolves.toMatchObject({
      body: { status: "starting" },
      status: 200,
    });
  });
});
