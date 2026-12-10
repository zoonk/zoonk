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

async function readWriting(goalId: string) {
  const response = await readMockWriting(
    new NextRequest(`http://localhost/v1/goals/${goalId}/mock-writing`),
    { params: Promise.resolve({ goalId }) },
  );

  return { body: await response.json(), status: response.status };
}

describe("GET mock writing", () => {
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
    await prisma.followUp.deleteMany({ where: { key: goalId } });

    vi.mocked(getHookByToken).mockRejectedValueOnce(new Error("Workflow storage unavailable"));

    await expect(readWriting(goalId)).resolves.toMatchObject({
      body: { status: "starting" },
      status: 200,
    });
  });
});
