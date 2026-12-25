import { randomUUID } from "node:crypto";
import { STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signInProposer } from "../content-fixes/_test-utils/content-fix-steps";
import { readLessonActivitiesSource } from "../library/lessons/add-lesson-activities";
import {
  LESSONS_PER_DAY,
  readLessonActivitiesJob,
  resumeLessonActivitiesJob,
  startLessonActivitiesJob,
} from "./lesson-activities";
import { readLessonActivitiesProposal } from "./lesson-activity-proposals";
import { claimNextLessonActivity, endLessonActivitiesJob } from "./lesson-activity-runs";

function draft(lessonId: string) {
  return {
    added: [],
    dropped: [],
    findings: [],
    lessonId,
    reason: `Adds an activity to ${lessonId}`,
    setScreens: { screens: [], version: 1 },
    status: "drafted",
  };
}

vi.mock(import("../library/lessons/add-lesson-activities"), async (original) => ({
  ...(await original()),
  readLessonActivitiesSource: vi.fn(),
}));

const byId = (left: string, right: string) => left.localeCompare(right);

const ids = (count: number) => Array.from({ length: count }, () => randomUUID());

async function started(lessonIds: string[]) {
  const result = await startLessonActivitiesJob({ lessonIds });

  if (result.status !== "started") {
    throw new Error(`Expected a new job, got ${JSON.stringify(result)}`);
  }

  return result.job;
}

/** Ends what a test left running: one job of a kind runs at a time across staff. */
async function endRunningJobs() {
  await db
    .update(tables.staffJobs)
    .set({ endedAt: new Date() })
    .where(matching.staffJobs({ endedAt: { isNull: true } }));
}

describe(startLessonActivitiesJob, () => {
  afterEach(endRunningJobs);

  it("needs a login that can propose fixes", async () => {
    await signInProposer([STAFF_READ_SCOPE]);

    await expect(startLessonActivitiesJob({ lessonIds: ids(1) })).resolves.toStrictEqual({
      status: "missingScope",
    });
  });

  it("joins the job a rerun names, and makes another start wait for it", async () => {
    await signInProposer();
    const lessonIds = ids(3);
    const job = await started(lessonIds);

    expect(job).toMatchObject({ counts: { queued: 3 }, endedAt: null, lessons: 3 });

    await expect(
      startLessonActivitiesJob({ lessonIds: lessonIds.toReversed() }),
    ).resolves.toMatchObject({ job: { id: job.id }, status: "joined" });

    await expect(startLessonActivitiesJob({ lessonIds: ids(2) })).resolves.toMatchObject({
      job: { id: job.id },
      status: "busy",
    });
  });

  it("starts a new job for a rerun once the last one ended, so changed lessons draft again", async () => {
    await signInProposer();
    const lessonIds = ids(2);
    const first = await started(lessonIds);

    await db
      .update(tables.staffJobItems)
      .set({ status: "drafted" })
      .where(eq(tables.staffJobItems.jobId, first.id));

    await endLessonActivitiesJob(first.id);

    const again = await started(lessonIds);

    expect(again.id).not.toBe(first.id);
  });

  it("refuses a start past the day's limit, all or nothing, and says when it fits", async () => {
    const user = await signInProposer();

    const filler = foundRow(
      await db
        .insert(tables.staffJobs)
        .values({ endedAt: new Date(), key: randomUUID(), proposerId: user.id })
        .returning(),
    );

    try {
      await db
        .insert(tables.staffJobItems)
        .values(
          ids(LESSONS_PER_DAY - 5).map((targetId, position) => ({
            jobId: filler.id,
            position,
            status: "drafted" as const,
            targetId,
          })),
        );

      const before = await db.$count(tables.staffJobs);

      await expect(startLessonActivitiesJob({ lessonIds: ids(20) })).resolves.toStrictEqual({
        message: expect.stringMatching(
          new RegExp(
            `Drafting 20 lessons would pass the limit of ${LESSONS_PER_DAY} per 24 hours: \\d+ already started\\. \\d+ can start now; room for 20 opens at \\d{4}-`,
            "u",
          ),
        ),
        status: "limited",
      });

      await expect(db.$count(tables.staffJobs)).resolves.toBe(before);
    } finally {
      await db.delete(tables.staffJobs).where(eq(tables.staffJobs.id, filler.id));
    }
  });
});

describe(resumeLessonActivitiesJob, () => {
  afterEach(endRunningJobs);

  it("answers a login that can propose with the job, and others with why not", async () => {
    await signInProposer();
    const job = await started(ids(1));

    await expect(resumeLessonActivitiesJob({ jobId: job.id })).resolves.toMatchObject({
      job: { id: job.id },
      status: "resumed",
    });

    await expect(resumeLessonActivitiesJob({ jobId: randomUUID() })).resolves.toMatchObject({
      status: "notFound",
    });

    await signInProposer([STAFF_READ_SCOPE]);

    await expect(resumeLessonActivitiesJob({ jobId: job.id })).resolves.toStrictEqual({
      status: "missingScope",
    });
  });
});

describe(claimNextLessonActivity, () => {
  afterEach(endRunningJobs);

  it("hands each lesson to one lane in the staff person's order, and a lane its own first", async () => {
    await signInProposer();
    const lessonIds = ids(3);
    const job = await started(lessonIds);
    const jobId = job.id;

    const [first, second] = await Promise.all([
      claimNextLessonActivity({ jobId, lane: 0 }),
      claimNextLessonActivity({ jobId, lane: 1 }),
    ]);

    const claimed = [first ?? "", second ?? ""];

    expect(claimed.toSorted(byId)).toStrictEqual(lessonIds.slice(0, 2).toSorted(byId));

    await expect(claimNextLessonActivity({ jobId, lane: 0 })).resolves.toBe(first);

    await db
      .update(tables.staffJobItems)
      .set({ status: "drafted" })
      .where(matching.staffJobItems({ jobId, targetId: { in: [...claimed] } }));

    await endLessonActivitiesJob(jobId);

    await expect(readLessonActivitiesJob({ jobId })).resolves.toMatchObject({
      job: { endedAt: null },
    });

    await expect(claimNextLessonActivity({ jobId, lane: 1 })).resolves.toBe(lessonIds[2]);
    await expect(claimNextLessonActivity({ jobId, lane: 0 })).resolves.toBeNull();
  });
});

describe(readLessonActivitiesProposal, () => {
  afterEach(endRunningJobs);

  it("lists an ended job's drafts in the order the lessons were named, leaving out stale ones", async () => {
    const user = await signInProposer();
    const lessonIds = ids(3);
    const changed = randomUUID();

    vi.mocked(readLessonActivitiesSource).mockImplementation(async (lessonId) =>
      lessonId === changed ? "newer" : "base",
    );

    const job = foundRow(
      await db
        .insert(tables.staffJobs)
        .values({ endedAt: new Date(), key: randomUUID(), proposerId: user.id })
        .returning(),
    );

    await db
      .insert(tables.lessonActivityDrafts)
      .values(
        [...lessonIds, changed].map((lessonId) => ({
          base: "base",
          draft: draft(lessonId),
          lessonId,
        })),
      );

    await db
      .insert(tables.staffJobItems)
      .values({ jobId: job.id, position: 9, source: "base", status: "drafted", targetId: changed });

    if (lessonIds.length > 0) {
      await db
        .insert(tables.staffJobItems)
        .values(
          lessonIds.map((targetId, position) => ({
            jobId: job.id,
            position: 2 - position,
            source: "base",
            status: position === 1 ? ("skipped" as const) : ("drafted" as const),
            targetId,
          })),
        );
    }

    const page = await readLessonActivitiesProposal({ jobId: job.id, page: 1 });

    expect(page).toMatchObject({
      page: 1,
      pages: 1,
      proposal: {
        fixes: [lessonIds[2], lessonIds[0]].map((lessonId) => ({
          changes: [{ id: lessonId, model: "Lesson", setScreens: { screens: [], version: 1 } }],
          reason: `Adds an activity to ${lessonId}`,
        })),
      },
      stale: [changed],
      status: "ready",
    });

    await expect(readLessonActivitiesJob({ jobId: job.id })).resolves.toMatchObject({
      job: { counts: { drafted: 3, skipped: 1 }, proposals: 1 },
      skipped: [{ lessonId: lessonIds[1] }],
      status: "ready",
    });
  });
});
