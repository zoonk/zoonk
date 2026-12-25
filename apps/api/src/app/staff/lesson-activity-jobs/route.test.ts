import { randomUUID } from "node:crypto";
import { STAFF_PROPOSE_SCOPE, STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { db, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { cliTokenFixture } from "../../../../../../packages/auth/src/_test-utils/cli-tokens";
import { staffRequest } from "../_test-utils/requests";
import { sendStaffAuthorization } from "../_test-utils/staff-authorization";
import { GET as readJob, POST as resumeJob } from "./[jobId]/route";
import { POST as startJob } from "./route";

async function signIn(scopes = [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE]) {
  const user = await userFixture({ role: "admin" });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  sendStaffAuthorization(`Bearer ${accessToken}`);
}

function post(body: unknown) {
  return startJob(staffRequest({ body, path: "/staff/lesson-activity-jobs" }));
}

function read(jobId: string) {
  return readJob(new Request(`http://localhost/staff/lesson-activity-jobs/${jobId}`), {
    params: Promise.resolve({ jobId }),
  });
}

function startedLanes() {
  return vi.mocked(start).mock.calls.map(([, args]) => args);
}

describe("staff lesson activities", () => {
  beforeEach(() => {
    vi.mocked(start).mockResolvedValue({ runId: "lane-run" } as never);
  });

  afterEach(async () => {
    await db
      .update(tables.staffJobs)
      .set({ endedAt: new Date() })
      .where(matching.staffJobs({ endedAt: { isNull: true } }));
  });

  it("starts one lane per lesson up to the lane count, and a rerun joins the job", async () => {
    await signIn();
    const lessonIds = [randomUUID(), randomUUID()];

    const response = await post({ lessonIds });

    expect(response.status).toBe(202);

    const { job } = (await response.json()) as { job: { id: string } };

    expect(startedLanes()).toStrictEqual([
      [{ jobId: job.id, lane: 0 }],
      [{ jobId: job.id, lane: 1 }],
    ]);

    const again = await post({ lessonIds });

    expect(again.status).toBe(202);
    await expect(again.json()).resolves.toMatchObject({ job: { id: job.id }, status: "joined" });

    const busy = await post({ lessonIds: [randomUUID()] });

    expect(busy.status).toBe(409);

    await expect(busy.json()).resolves.toMatchObject({
      error: { code: "BUSY", details: { job: { id: job.id } } },
    });

    vi.mocked(start).mockClear();

    const resumed = await resumeJob(
      staffRequest({ body: {}, path: `/staff/lesson-activity-jobs/${job.id}` }),
      { params: Promise.resolve({ jobId: job.id }) },
    );

    expect(resumed.status).toBe(200);
    expect(startedLanes()).toHaveLength(2);

    const progress = await read(job.id);

    expect(progress.status).toBe(200);

    await expect(progress.json()).resolves.toMatchObject({
      failed: [],
      job: { counts: { queued: 2 }, endedAt: null, id: job.id, lessons: 2 },
      skipped: [],
    });
  });

  it("carries the tip kind through start, admission and resume", async () => {
    await signIn();
    const lessonIds = [randomUUID()];
    const response = await post({ kind: "tip", lessonIds });

    expect(response.status).toBe(202);

    const { job } = (await response.json()) as { job: { id: string; kind: string } };

    expect(job.kind).toBe("tip");
    expect(startedLanes()).toStrictEqual([[{ jobId: job.id, kind: "tip", lane: 0 }]]);

    await expect(post({ lessonIds })).resolves.toMatchObject({ status: 409 });
    await expect(post({ kind: "tip", lessonIds })).resolves.toMatchObject({ status: 202 });

    vi.mocked(start).mockClear();

    const resumed = await resumeJob(
      staffRequest({ body: {}, path: `/staff/lesson-activity-jobs/${job.id}` }),
      { params: Promise.resolve({ jobId: job.id }) },
    );

    await expect(resumed.json()).resolves.toMatchObject({ job: { id: job.id, kind: "tip" } });
    expect(startedLanes()).toStrictEqual([[{ jobId: job.id, kind: "tip", lane: 0 }]]);
  });

  it("needs a staff login that can propose, and a valid list of lessons", async () => {
    sendStaffAuthorization();

    await expect(post({ lessonIds: [randomUUID()] })).resolves.toMatchObject({ status: 401 });

    await signIn([STAFF_READ_SCOPE]);
    const readOnly = await post({ lessonIds: [randomUUID()] });

    expect(readOnly.status).toBe(403);
    await expect(readOnly.json()).resolves.toMatchObject({ error: { code: "SCOPE_REQUIRED" } });

    await signIn();

    await expect(post({ lessonIds: ["not-an-id"] })).resolves.toMatchObject({ status: 400 });
    expect(start).not.toHaveBeenCalled();
  });
});
