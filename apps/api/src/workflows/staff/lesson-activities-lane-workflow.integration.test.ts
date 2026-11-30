import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { getRun } from "workflow/api";
import { startOnce } from "../_shared/run-token";
import {
  getLessonActivitiesLaneToken,
  lessonActivitiesLaneWorkflow,
} from "./lesson-activities-lane-workflow";

describe(lessonActivitiesLaneWorkflow, () => {
  it("drafts each of a job's lessons once across its lanes, and ends the job", async () => {
    const [proposer, ...lessons] = await Promise.all([
      userFixture({ role: "admin" }),
      ...Array.from({ length: 4 }, () => libraryLessonFixture({ contentStatus: "pending" })),
    ]);

    const job = await prisma.lessonActivityJob.create({
      data: {
        items: { create: lessons.map((lesson, position) => ({ lessonId: lesson.id, position })) },
        key: randomUUID(),
        proposerId: proposer.id,
      },
    });

    const startLane = (lane: number) =>
      startOnce(
        lessonActivitiesLaneWorkflow,
        [{ jobId: job.id, lane }],
        getLessonActivitiesLaneToken({ jobId: job.id, lane }),
      );

    const runs = await Promise.all([startLane(0), startLane(1)]);
    await Promise.all(runs.map((runId) => getRun(runId).returnValue));

    const items = await prisma.lessonActivityJobItem.findMany({ where: { jobId: job.id } });

    expect(items).toHaveLength(4);
    expect(items.every(({ status }) => status === "skipped")).toBe(true);

    await expect(
      prisma.lessonActivityJob.findUniqueOrThrow({ where: { id: job.id } }),
    ).resolves.toMatchObject({ endedAt: expect.any(Date) });
  });
});
