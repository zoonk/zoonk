import { lessonContentWorkflow } from "@/workflows/lessons/lesson-content-workflow";
import { approveSetAsideRedraft } from "@zoonk/core/library/lessons/redraft-set-aside-lesson";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { POST as createLessonRedraft } from "./route";

vi.mock("@zoonk/core/library/lessons/redraft-set-aside-lesson", () => ({
  approveSetAsideRedraft: vi.fn(),
}));

vi.mock("@/workflows/lessons/lesson-content-workflow", () => ({ lessonContentWorkflow: vi.fn() }));

const LESSON_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190b";

function redraft(body?: unknown) {
  return createLessonRedraft(
    new NextRequest(`http://localhost/v1/library/lessons/${LESSON_ID}/redrafts`, {
      body: body === undefined ? null : JSON.stringify(body),
      method: "POST",
    }),
    { params: Promise.resolve({ lessonId: LESSON_ID }) },
  );
}

describe("POST /v1/library/lessons/{lessonId}/redrafts", () => {
  beforeEach(() => {
    vi.mocked(approveSetAsideRedraft).mockResolvedValue({ status: "approved" });
  });

  it("starts the lesson's writing run once the passkey approves it", async () => {
    const response = await redraft();

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toStrictEqual({ lessonId: LESSON_ID });

    expect(approveSetAsideRedraft).toHaveBeenCalledWith({
      approval: undefined,
      lessonId: LESSON_ID,
    });

    expect(start).toHaveBeenCalledExactlyOnceWith(
      lessonContentWorkflow,
      [{ lessonId: LESSON_ID, releaseSetAside: true }],
      { experimental_hook: { token: `lesson-content:${LESSON_ID}` } },
    );
  });

  it.each([
    [{ status: "unauthorized" as const }, 401],
    [{ status: "forbidden" as const }, 403],
    [{ status: "notFound" as const }, 404],
    [{ status: "needsPasskey" as const }, 403],
    [{ status: "approvalRefused" as const }, 403],
  ])("answers %o with HTTP %i and starts nothing", async (result, status) => {
    vi.mocked(approveSetAsideRedraft).mockResolvedValue(result);

    const response = await redraft({});

    expect(response.status).toBe(status);
    expect(start).not.toHaveBeenCalled();
  });

  it("answers 428 with the challenge a staff passkey signs before anything changes", async () => {
    const options = {
      allowCredentials: [],
      challenge: "challenge",
      rpId: "localhost",
      timeout: 300_000,
      userVerification: "required" as const,
    };

    vi.mocked(approveSetAsideRedraft).mockResolvedValue({ options, status: "approvalNeeded" });

    const response = await redraft();

    expect(response.status).toBe(428);
    expect(start).not.toHaveBeenCalled();
  });
});
