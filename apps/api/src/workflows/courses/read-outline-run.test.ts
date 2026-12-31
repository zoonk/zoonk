import { getCourseOutlineOwner } from "@zoonk/core/library/curriculum/course-outline-state";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { getHookByToken, getRun } from "workflow/api";
import { HookNotFoundError } from "workflow/errors";
import { mockLastRunEvent } from "../../../mocks/workflow-runtime";
import { WRITTEN_AHEAD } from "./outline-tokens";
import { isOutlining } from "./read-outline-run";
import { claimCourseOutlineStep } from "./steps/course-outline-steps";

describe(isOutlining, () => {
  it("waits for a slow owner and lets a retry take over as soon as it ends", async () => {
    const runId = "slow-outline";
    const course = await courseFixture({ outlineRunId: runId, outlineStatus: "running" });

    const input = {
      courseId: course.id,
      goalId: crypto.randomUUID(),
      lessonsAskedAt: Date.now(),
      runId,
    };

    const goalRun = { ...input, courseId: null, lessonsAskedAt: null };
    const retry = { courseId: course.id, workflowRunId: "retry" };

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as ReturnType<typeof getRun>);

    mockLastRunEvent(runId, {
      createdAt: new Date(Date.now() - 16 * MS_PER_MINUTE),
      eventType: "step_started",
    });

    await expect(isOutlining(input)).resolves.toBe(true);
    await expect(isOutlining(goalRun)).resolves.toBe(true);

    await expect(claimCourseOutlineStep(retry)).resolves.toMatchObject({ value: "running" });

    await expect(getCourseOutlineOwner(course.id)).resolves.toBe(runId);

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("cancelled"),
    } as ReturnType<typeof getRun>);

    await expect(isOutlining(input)).resolves.toBe(false);
    await expect(isOutlining(goalRun)).resolves.toBe(false);

    await expect(getCourseOutlineOwner(course.id)).resolves.toBe(runId);

    await expect(claimCourseOutlineStep(retry)).resolves.toMatchObject({ value: "claimed" });

    await expect(getCourseOutlineOwner(course.id)).resolves.toBe("retry");
  });

  it("follows a preparation before the claim, then a replacement even while the old owner is stalled, but never a level written ahead of everyone", async () => {
    const courseId = crypto.randomUUID();
    const goalId = crypto.randomUUID();
    const input = { courseId, goalId, lessonsAskedAt: Date.now(), runId: "stalled" };
    const holders = new Map([[`goal-preparation:${goalId}:${input.lessonsAskedAt}`, "preparing"]]);

    vi.mocked(getHookByToken).mockImplementation(async (token) => {
      const runId = holders.get(token);

      if (!runId) {
        throw new HookNotFoundError(token);
      }

      const metadata = Promise.resolve(runId === "ahead" ? WRITTEN_AHEAD : undefined);
      return { metadata, runId } as Awaited<ReturnType<typeof getHookByToken>>;
    });

    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      status: Promise.resolve("running"),
    } as ReturnType<typeof getRun>);

    mockLastRunEvent("stalled", {
      createdAt: new Date(Date.now() - 31 * MS_PER_MINUTE),
      eventType: "step_started",
    });

    await expect(isOutlining(input)).resolves.toBe(true);

    holders.clear();
    const preparing = `goal-preparation:${goalId}:${input.lessonsAskedAt}`;
    holders.set(`${preparing}:${courseId}`, "starting");
    holders.set(`${preparing}:${crypto.randomUUID()}`, "later");

    await expect(isOutlining(input)).resolves.toBe(true);

    holders.delete(`${preparing}:${courseId}`);

    await expect(isOutlining(input)).resolves.toBe(false);

    holders.set(`course-outline:${courseId}`, "replacement");

    await expect(isOutlining(input)).resolves.toBe(true);

    holders.set(`course-outline:${courseId}`, "ahead");

    await expect(isOutlining(input)).resolves.toBe(false);
  });
});
