import { researchWorkflow } from "@/workflows/research/research-workflow";
import { claimNewAttempt } from "@zoonk/core/goals/claim-new-attempt";
import { answerGoalUploadRequest } from "@zoonk/core/library/sources/goal-upload-request";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import { mockLastRunEvent } from "../../../../mocks/workflow-runtime";
import { POST as createResearch } from "./route";

vi.mock("@zoonk/core/library/sources/goal-upload-request", () => ({
  answerGoalUploadRequest: vi.fn(),
}));

vi.mock("@zoonk/core/goals/claim-new-attempt", () => ({ claimNewAttempt: vi.fn() }));

const GOAL_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190b";
const SOURCE_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190c";

function researchRequest(body: unknown) {
  return new NextRequest("http://localhost/v1/research", {
    body: JSON.stringify(body),
    method: "POST",
  });
}

function lastRun({ exists = true, status }: { exists?: boolean; status: string }) {
  vi.mocked(getRun).mockReturnValue({
    exists: Promise.resolve(exists),
    status: Promise.resolve(status),
  } as unknown as ReturnType<typeof getRun>);
}

function goalWithRun(researchRunId: string | null, answerId?: string) {
  vi.mocked(answerGoalUploadRequest).mockResolvedValue({
    goalId: GOAL_ID,
    onboardingMissions: null,
    ...(answerId && { pendingUploadAnswer: { answerId, userId: "learner" } }),
    researchRunId,
    sourceIds: answerId ? [SOURCE_ID] : [],
    status: "ready",
  });
}

describe("POST /v1/research", () => {
  beforeEach(() => {
    vi.mocked(claimNewAttempt).mockResolvedValue({ status: "allowed" });

    vi.mocked(start).mockResolvedValue({
      runId: "wrun_new",
      status: Promise.resolve("pending"),
    } as unknown as Awaited<ReturnType<typeof start>>);
  });

  it("follows the goal's completed research run instead of paying for another", async () => {
    goalWithRun("wrun_first");
    lastRun({ status: "completed" });

    const response = await createResearch(researchRequest({ goalId: GOAL_ID }));

    expect(response.status).toBe(202);
    expect(response.headers.get("Location")).toBe("/v1/research/wrun_first");

    await expect(response.json()).resolves.toStrictEqual({
      id: "wrun_first",
      onboardingMissions: null,
      result: null,
      status: "completed",
    });

    expect(start).not.toHaveBeenCalled();
  });

  it("starts again only after a failed run, or when the goal has none", async () => {
    goalWithRun("wrun_first");
    lastRun({ status: "failed" });

    const retried = await createResearch(researchRequest({ goalId: GOAL_ID }));

    goalWithRun(null);
    const first = await createResearch(researchRequest({ goalId: GOAL_ID }));

    expect([retried.status, first.status]).toStrictEqual([202, 202]);
    expect(start).toHaveBeenCalledTimes(2);

    expect(start).toHaveBeenCalledWith(researchWorkflow, [{ goalId: GOAL_ID }], {
      hook: { token: `research-goal:${GOAL_ID}` },
    });
  });

  it("claims a run after one that failed, never the first, and starts none when it's refused", async () => {
    goalWithRun(null);
    await createResearch(researchRequest({ goalId: GOAL_ID }));

    expect(claimNewAttempt).not.toHaveBeenCalled();

    vi.mocked(start).mockClear();

    vi.mocked(claimNewAttempt).mockResolvedValue({
      limit: { limit: 1, period: "day", resource: "aiSpend", tier: "free" },
      status: "limitReached",
    });

    goalWithRun("wrun_first");
    lastRun({ status: "failed" });

    const refused = await createResearch(researchRequest({ goalId: GOAL_ID }));

    expect(refused.status).toBe(402);
    expect(start).not.toHaveBeenCalled();

    expect(claimNewAttempt).toHaveBeenCalledExactlyOnceWith({
      failure: "wrun_first",
      goalId: GOAL_ID,
      work: "research",
    });
  });

  it("starts again when the goal's run says it's running but stalled, as a restart leaves it", async () => {
    goalWithRun("wrun_first");
    lastRun({ status: "running" });

    mockLastRunEvent("wrun_first", {
      createdAt: new Date(Date.now() - 60 * 60 * 1000),
      eventType: "step_started",
    });

    const response = await createResearch(researchRequest({ goalId: GOAL_ID }));

    expect(response.headers.get("Location")).toBe("/v1/research/wrun_new");

    expect(start).toHaveBeenCalledExactlyOnceWith(researchWorkflow, [{ goalId: GOAL_ID }], {
      hook: { token: `research-goal:${GOAL_ID}` },
    });
  });

  it("follows a run that's asleep until its next check, however long ago it went to sleep", async () => {
    goalWithRun("wrun_first");
    lastRun({ status: "running" });

    mockLastRunEvent("wrun_first", {
      createdAt: new Date(Date.now() - 30 * 60 * 1000),
      eventData: { resumeAt: new Date(Date.now() + 60 * 1000) },
      eventType: "wait_created",
    });

    const response = await createResearch(researchRequest({ goalId: GOAL_ID }));

    expect(response.headers.get("Location")).toBe("/v1/research/wrun_first");
    expect(start).not.toHaveBeenCalled();
  });

  it("reads the uploads that answer the goal's ask in a new run, even beside a running one", async () => {
    goalWithRun("wrun_first", "answer");
    lastRun({ status: "running" });

    const response = await createResearch(
      researchRequest({ goalId: GOAL_ID, sourceIds: [SOURCE_ID] }),
    );

    expect(response.status).toBe(202);

    expect(start).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      [{ answerId: "answer", userId: "learner" }],
      { hook: { token: "research-upload-answer:answer" } },
    );
  });

  it.each([
    { code: "CONFLICT", httpStatus: 409, status: "noUploadRequest" },
    { code: "UPLOAD_ALREADY_READ", httpStatus: 409, status: "alreadyAnswered" },
    { code: "UPLOAD_UNREADABLE", httpStatus: 422, status: "unreadable" },
  ] as const)(
    "refuses uploads that can't answer the ask ($status)",
    async ({ code, httpStatus, status }) => {
      vi.mocked(answerGoalUploadRequest).mockResolvedValue({ status });

      const response = await createResearch(
        researchRequest({ goalId: GOAL_ID, sourceIds: [SOURCE_ID] }),
      );

      expect(response.status).toBe(httpStatus);
      await expect(response.json()).resolves.toMatchObject({ error: { code } });
      expect(start).not.toHaveBeenCalled();
    },
  );
});
