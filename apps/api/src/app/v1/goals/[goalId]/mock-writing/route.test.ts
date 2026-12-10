import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../../../../packages/core/src/_test-utils/mock-session";
import { getHookByToken } from "../../../../../../mocks/workflow-api";
import { GET as readMockWriting } from "./route";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

const DAY_1 = { area: null, day: 1, kind: "full" } as const;
const DAY_1_PAPER = JSON.stringify(["full", 1, null]);

async function owedMockGoal() {
  const user = await userFixture();

  const goal = await goalFixture({
    kind: "exam",
    requestedMock: { papers: [DAY_1_PAPER], shape: DAY_1 },
    userId: user.id,
  });

  await prisma.followUp.create({
    data: {
      input: { examBlueprintId: null, goalId: goal.id, later: false, paper: DAY_1_PAPER },
      key: goal.id,
      kind: "prepareMockSupply",
      userId: user.id,
    },
  });

  mockSession(user.id);
  return goal.id;
}

describe("GET mock writing", () => {
  it("answers a poll whose run lookup failed as still starting, reported once", async () => {
    const goalId = await owedMockGoal();
    const sent = recordFailureReports();
    const failure = new Error("Workflow storage unavailable");

    vi.mocked(getHookByToken).mockRejectedValueOnce(failure);

    const response = await readMockWriting(
      new NextRequest(`http://localhost/v1/goals/${goalId}/mock-writing`),
      { params: Promise.resolve({ goalId }) },
    );

    expect(response.status).toBe(200);

    await expect(response.json()).resolves.toStrictEqual({
      generationId: null,
      namespace: null,
      status: "starting",
    });

    expect(sent).toStrictEqual([
      expect.objectContaining({
        error: failure,
        operation: "Looking up a mock paper's writer failed",
      }),
    ]);
  });
});
