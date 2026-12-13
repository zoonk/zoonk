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
  it.each(["activities", "tip"] as const)(
    "drafts a %s job across its lanes and ends it",
    async (kind) => {
      const [proposer, ...lessons] = await Promise.all([
        userFixture({ role: "admin" }),
        ...Array.from({ length: 4 }, () =>
          libraryLessonFixture({ contentStatus: "pending", targetLanguage: null }),
        ),
      ]);

      const job = await prisma.staffJob.create({
        data: {
          items: { create: lessons.map((lesson, position) => ({ position, targetId: lesson.id })) },
          key: randomUUID(),
          kind: "lessonActivities",
          proposerId: proposer.id,
        },
      });

      const startLane = (lane: number) =>
        startOnce(
          lessonActivitiesLaneWorkflow,
          [{ jobId: job.id, kind, lane }],
          getLessonActivitiesLaneToken({ jobId: job.id, lane }),
        );

      const runs = await Promise.all([startLane(0), startLane(1)]);
      await Promise.all(runs.map((runId) => getRun(runId).returnValue));

      const items = await prisma.staffJobItem.findMany({ where: { jobId: job.id } });

      expect(items).toHaveLength(4);

      expect(
        items.every(
          ({ reason, status }) =>
            status === "skipped" &&
            reason === (kind === "tip" ? "Not a language lesson." : "Not written yet."),
        ),
      ).toBe(true);

      await expect(
        prisma.staffJob.findUniqueOrThrow({ where: { id: job.id } }),
      ).resolves.toMatchObject({ endedAt: expect.any(Date) });
    },
  );
});
