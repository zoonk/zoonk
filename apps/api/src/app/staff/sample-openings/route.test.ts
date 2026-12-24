import { randomUUID } from "node:crypto";
import { lessonContentWorkflow } from "@/workflows/lessons/lesson-content-workflow";
import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { found, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import { cliTokenFixture } from "../../../../../../packages/auth/src/_test-utils/cli-tokens";
import { openingCourseFixture } from "../../../../../../packages/core/src/goals/_test-utils/opening-course";
import { staffRequest } from "../_test-utils/requests";
import { sendStaffAuthorization } from "../_test-utils/staff-authorization";
import { POST as postSampleOpenings } from "./route";

async function signInRepairStaff() {
  const user = await userFixture({ role: "admin" });

  const { accessToken } = await cliTokenFixture({
    scopes: [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE],
    user,
  });

  sendStaffAuthorization(`Bearer ${accessToken}`);
}

function sampleOpenings(body: Record<string, unknown>) {
  return postSampleOpenings(staffRequest({ body, path: "/staff/sample-openings" }));
}

describe("sample openings", () => {
  beforeEach(() => {
    vi.mocked(start).mockResolvedValue({ runId: "opening-run" } as never);
  });

  it("writes a listed opening in the background and refuses one the lessons to try don't show", async () => {
    const learner = await userFixture();

    const { chapters, course } = await openingCourseFixture({
      chapters: [{ written: false }],
      language: "tr",
      title: "Physics",
    });

    await Promise.all(
      Array.from({ length: 3 }, () =>
        goalFixture({ kind: "learn", primaryCourseId: course.id, userId: learner.id }),
      ),
    );

    const lessonId = chapters[0]?.lessons[0]?.id;
    await signInRepairStaff();

    const unnamed = await sampleOpenings({ apply: true });

    expect(unnamed.status).toBe(400);

    const refused = await sampleOpenings({ apply: true, lessonIds: [lessonId, randomUUID()] });

    expect(refused.status).toBe(409);
    expect(start).not.toHaveBeenCalled();

    const applied = await sampleOpenings({ apply: true, lessonIds: [lessonId] });

    await expect(applied.json()).resolves.toMatchObject({
      skipped: [],
      writing: [{ lessonId, runId: "opening-run" }],
    });

    expect(vi.mocked(start).mock.calls).toStrictEqual([
      [lessonContentWorkflow, [{ forExam: false, lessonId, wait: "later" }], expect.anything()],
    ]);
  });

  it("writes again an opening whose writer no longer exists, so the new run takes its claim", async () => {
    const learner = await userFixture();

    const { chapters, course } = await openingCourseFixture({
      chapters: [{ written: false }],
      language: "ko",
      title: "Chemistry",
    });

    await goalFixture({ kind: "learn", primaryCourseId: course.id, userId: learner.id });

    const lessonId = chapters[0]?.lessons[0]?.id ?? "";

    await found(
      prisma.orm.public.Lesson.where({ id: lessonId }).updateAll({
        contentRunId: "wrun_gone",
        contentStatus: "running",
      }),
    );

    vi.mocked(getRun).mockReturnValue({ exists: Promise.resolve(false) } as never);
    await signInRepairStaff();

    const applied = await sampleOpenings({ apply: true, lessonIds: [lessonId] });

    await expect(applied.json()).resolves.toMatchObject({
      skipped: [],
      writing: [{ lessonId, runId: "opening-run" }],
    });
  });
});
