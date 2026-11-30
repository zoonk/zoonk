import { randomUUID } from "node:crypto";
import { advanceLessonActivity } from "@zoonk/core/staff/lesson-activity-runs";
import { prisma } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { lessonActivitiesLaneWorkflow } from "./lesson-activities-lane-workflow";

vi.mock(import("@zoonk/core/staff/lesson-activity-runs"), async (original) => {
  const actual = await original();
  return { ...actual, advanceLessonActivity: vi.fn(actual.advanceLessonActivity) };
});

async function jobFixture(lessonIds: string[]) {
  const proposer = await userFixture({ role: "admin" });

  return prisma.lessonActivityJob.create({
    data: {
      items: { create: lessonIds.map((lessonId, position) => ({ lessonId, position })) },
      key: randomUUID(),
      proposerId: proposer.id,
    },
  });
}

function itemsOf(jobId: string) {
  return prisma.lessonActivityJobItem.findMany({
    orderBy: { position: "asc" },
    select: { lessonId: true, reason: true, status: true },
    where: { jobId },
  });
}

describe(lessonActivitiesLaneWorkflow, () => {
  it("drafts every queued lesson, records a lesson that keeps failing, and ends the job", async () => {
    const [unwritten, failing] = await Promise.all([
      libraryLessonFixture({ contentStatus: "pending" }),
      libraryLessonFixture({ contentStatus: "pending" }),
    ]);

    const missing = randomUUID();
    const job = await jobFixture([unwritten.id, missing, failing.id]);

    const advance = vi.mocked(advanceLessonActivity);
    const actual = advance.getMockImplementation();

    advance.mockImplementation((state) =>
      state.lessonId === failing.id || !actual
        ? Promise.reject(new Error("provider down"))
        : actual(state),
    );

    await lessonActivitiesLaneWorkflow({ jobId: job.id, lane: 0 });

    await expect(itemsOf(job.id)).resolves.toStrictEqual([
      { lessonId: unwritten.id, reason: "Not written yet.", status: "skipped" },
      { lessonId: missing, reason: "Not a Library lesson.", status: "skipped" },
      { lessonId: failing.id, reason: expect.stringContaining("Retry"), status: "failed" },
    ]);

    await expect(
      prisma.lessonActivityJob.findUniqueOrThrow({ where: { id: job.id } }),
    ).resolves.toMatchObject({ endedAt: expect.any(Date) });
  });

  it("starts again from the lesson it held when it stopped mid-lesson", async () => {
    const [held, next] = [randomUUID(), randomUUID()];
    const job = await jobFixture([held, next]);

    await prisma.lessonActivityJobItem.update({
      data: { lane: 3, status: "running" },
      where: { jobId_lessonId: { jobId: job.id, lessonId: held } },
    });

    await lessonActivitiesLaneWorkflow({ jobId: job.id, lane: 3 });

    expect(vi.mocked(advanceLessonActivity).mock.calls[0]?.[0]).toMatchObject({ lessonId: held });

    await expect(itemsOf(job.id)).resolves.toMatchObject([
      { lessonId: held, status: "skipped" },
      { lessonId: next, status: "skipped" },
    ]);
  });
});
