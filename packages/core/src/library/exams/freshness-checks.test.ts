import { db, foundRow, matching, tables } from "@zoonk/db";
import {
  examBlueprintFixture,
  sourceFixture,
  unnoticedSourceChangeFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { passkeyFixture } from "../../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { mockAdminSession, mockSession } from "../../_test-utils/mock-session";
import { withApproval } from "../../_test-utils/staff-approval";
import {
  listDueFreshnessTargets,
  scheduleFreshnessChecks,
  stopFreshnessChecks,
} from "./freshness-checks";

const SWEEP_AT = new Date("1990-06-01T06:00:00.000Z");

function hoursFromSweep(hours: number): Date {
  return new Date(SWEEP_AT.getTime() + hours * MS_PER_HOUR);
}

describe(listDueFreshnessTargets, () => {
  it("finds every exam and source due before the next daily sweep, the latest due first", async () => {
    const [overdueExam, laterTodayExam, tomorrowExam, overdueSource, unscheduledSource] =
      await Promise.all([
        examBlueprintFixture({ nextCheckAt: hoursFromSweep(-48) }),
        examBlueprintFixture({ nextCheckAt: hoursFromSweep(23) }),
        examBlueprintFixture({ nextCheckAt: hoursFromSweep(25) }),
        sourceFixture({ nextCheckAt: hoursFromSweep(-1) }),
        sourceFixture({ nextCheckAt: null }),
      ]);

    try {
      const targets = await listDueFreshnessTargets({ now: SWEEP_AT });

      expect(targets).toStrictEqual([
        { examBlueprintId: laterTodayExam.id, kind: "exam" },
        { examBlueprintId: overdueExam.id, kind: "exam" },
        { kind: "source", sourceId: overdueSource.id },
      ]);

      expect(targets).not.toContainEqual({ examBlueprintId: tomorrowExam.id, kind: "exam" });
      expect(targets).not.toContainEqual({ kind: "source", sourceId: unscheduledSource.id });
    } finally {
      await Promise.all([
        db
          .delete(tables.examBlueprints)
          .where(
            matching.examBlueprints({
              id: { in: [overdueExam.id, laterTodayExam.id, tomorrowExam.id] },
            }),
          ),
        db
          .delete(tables.sources)
          .where(matching.sources({ id: { in: [overdueSource.id, unscheduledSource.id] } })),
      ]);
    }
  });

  it("finds a checked source that still owes a notice before its check is due, until its notice failed three times", async () => {
    const nextCheckAt = hoursFromSweep(30 * 24);

    const [owing, stopped, exhausted] = await Promise.all([
      sourceFixture({ nextCheckAt }),
      sourceFixture({ nextCheckAt: null }),
      sourceFixture({ nextCheckAt, noticeFailures: 3 }),
    ]);

    const ids = [owing.id, stopped.id, exhausted.id];

    await Promise.all(
      ids.map((sourceId) =>
        unnoticedSourceChangeFixture({ changedAt: hoursFromSweep(-1), sourceId }),
      ),
    );

    try {
      const targets = await listDueFreshnessTargets({ now: SWEEP_AT });

      expect(targets).toContainEqual({ kind: "source", sourceId: owing.id });
      expect(targets).not.toContainEqual({ kind: "source", sourceId: stopped.id });
      expect(targets).not.toContainEqual({ kind: "source", sourceId: exhausted.id });
    } finally {
      await db.delete(tables.sources).where(matching.sources({ id: { in: [...ids] } }));
    }
  });
});

describe(scheduleFreshnessChecks, () => {
  it("makes unscheduled exams and sources due at the next sweep and keeps existing schedules", async () => {
    const now = new Date();
    const scheduled = new Date(now.getTime() + 72 * MS_PER_HOUR);

    const [exam, source, scheduledSource] = await Promise.all([
      examBlueprintFixture({ nextCheckAt: null }),
      sourceFixture({ nextCheckAt: null }),
      sourceFixture({ nextCheckAt: scheduled }),
    ]);

    await scheduleFreshnessChecks({
      now,
      targets: [
        { examBlueprintId: exam.id, kind: "exam" },
        { kind: "source", sourceId: source.id },
        { kind: "source", sourceId: scheduledSource.id },
      ],
    });

    const [storedExam, storedSources] = await Promise.all([
      db.query.examBlueprints.findFirst({ where: { id: exam.id } }).then(foundRow),
      db.query.sources.findMany({ where: { id: { in: [source.id, scheduledSource.id] } } }),
    ]);

    expect(storedExam.nextCheckAt).toStrictEqual(now);
    expect(storedSources.find((row) => row.id === source.id)?.nextCheckAt).toStrictEqual(now);

    expect(storedSources.find((row) => row.id === scheduledSource.id)?.nextCheckAt).toStrictEqual(
      scheduled,
    );
  });
});

describe(stopFreshnessChecks, () => {
  it("clears an exam's or a source's next check once staff approve it with their passkey", async () => {
    const nextCheckAt = new Date(Date.now() + MS_PER_HOUR);

    const [admin, learner, exam, source] = await Promise.all([
      userFixture({ role: "admin" }),
      userFixture(),
      examBlueprintFixture({ nextCheckAt }),
      sourceFixture({ nextCheckAt }),
    ]);

    const examTarget = { examBlueprintId: exam.id, kind: "exam" as const };
    mockSession(learner.id);

    await expect(stopFreshnessChecks({ target: examTarget })).resolves.toStrictEqual({
      status: "forbidden",
    });

    await expect(
      db.query.examBlueprints.findFirst({ where: { id: exam.id } }).then(foundRow),
    ).resolves.toMatchObject({ nextCheckAt });

    mockAdminSession(admin.id);
    const key = await passkeyFixture(admin.id);

    await expect(stopFreshnessChecks({ target: examTarget })).resolves.toMatchObject({
      status: "approvalNeeded",
    });

    await expect(
      db.query.examBlueprints.findFirst({ where: { id: exam.id } }).then(foundRow),
    ).resolves.toMatchObject({ nextCheckAt });

    await expect(
      Promise.all(
        [examTarget, { kind: "source" as const, sourceId: source.id }].map((target) =>
          withApproval(key, (approval) => stopFreshnessChecks({ approval, target })),
        ),
      ),
    ).resolves.toStrictEqual([{ status: "ready" }, { status: "ready" }]);

    const [storedExam, storedSource] = await Promise.all([
      db.query.examBlueprints.findFirst({ where: { id: exam.id } }).then(foundRow),
      db.query.sources.findFirst({ where: { id: source.id } }).then(foundRow),
    ]);

    expect(storedExam.nextCheckAt).toBeNull();
    expect(storedSource.nextCheckAt).toBeNull();
  });
});
