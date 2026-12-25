import { randomUUID } from "node:crypto";
import { advanceLessonActivity } from "@zoonk/core/staff/lesson-activity-runs";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { lessonActivitiesLaneWorkflow } from "./lesson-activities-lane-workflow";

vi.mock(import("@zoonk/core/staff/lesson-activity-runs"), async (original) => {
  const actual = await original();
  return { ...actual, advanceLessonActivity: vi.fn(actual.advanceLessonActivity) };
});

/** Already ended, so it never makes another test file's start wait; claiming doesn't read it. */
async function jobFixture(lessonIds: string[]) {
  const proposer = await userFixture({ role: "admin" });

  const job = foundRow(
    await db
      .insert(tables.staffJobs)
      .values({ endedAt: new Date(), key: randomUUID(), proposerId: proposer.id })
      .returning(),
  );

  await db
    .insert(tables.staffJobItems)
    .values(lessonIds.map((targetId, position) => ({ jobId: job.id, position, targetId })));

  return job;
}

function itemsOf(jobId: string) {
  return db.query.staffJobItems.findMany({
    columns: { reason: true, status: true, targetId: true },
    orderBy: { position: "asc" },
    where: { jobId },
  });
}

describe(lessonActivitiesLaneWorkflow, () => {
  it("drafts every queued lesson, records a lesson that keeps failing", async () => {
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
      { reason: "Not written yet.", status: "skipped", targetId: unwritten.id },
      { reason: "Not a Library lesson.", status: "skipped", targetId: missing },
      { reason: expect.stringContaining("Retry"), status: "failed", targetId: failing.id },
    ]);
  });

  it("starts again from the lesson it held when it stopped mid-lesson", async () => {
    const [held, next] = [randomUUID(), randomUUID()];
    const job = await jobFixture([held, next]);

    await db
      .update(tables.staffJobItems)
      .set({ lane: 3, status: "running" })
      .where(matching.staffJobItems({ jobId: job.id, targetId: held }));

    await lessonActivitiesLaneWorkflow({ jobId: job.id, lane: 3 });

    expect(vi.mocked(advanceLessonActivity).mock.calls[0]?.[0]).toMatchObject({ lessonId: held });

    await expect(itemsOf(job.id)).resolves.toMatchObject([
      { status: "skipped", targetId: held },
      { status: "skipped", targetId: next },
    ]);
  });
});
