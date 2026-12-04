import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { describe, expect, it } from "vitest";
import { getRun } from "workflow/api";
import { startOnce } from "../_shared/run-token";
import { clipAuditLane } from "./clip-audit-lane-workflow";

describe(clipAuditLane, () => {
  it("runs clip lanes and ends the job after reusing persisted recording verdicts", async () => {
    const { id: organizationId } = await aiOrganizationFixture();

    const words = await Promise.all(
      Array.from({ length: 3 }, () => {
        const id = randomUUID();

        return prisma.word.create({
          data: {
            audioUrl: `https://example.test/${id}.mp3`,
            id,
            organizationId,
            targetLanguage: "en",
            word: id,
          },
        });
      }),
    );

    const job = await prisma.staffJob.create({
      data: {
        items: {
          create: words.map(({ audioUrl, id }, position) => ({
            position,
            source: audioUrl,
            targetId: id,
          })),
        },
        key: "words:2000-01-02T00:00:00.000Z",
        kind: "clipAudit",
        proposerId: randomUUID(),
        reserved: 0,
      },
    });

    await prisma.clipAudit.createMany({
      data: words.map(({ audioUrl, id }) => ({
        added: "none",
        audioUrl: audioUrl!,
        claimExpiresAt: new Date(0),
        clipId: id,
        reading: "right",
        unit: "word",
      })),
    });

    const runs = await Promise.all(
      [0, 1].map((lane) =>
        startOnce(clipAuditLane, [{ jobId: job.id, lane }], `clip-audit:${job.id}:lane:${lane}`),
      ),
    );

    await Promise.all(runs.map((runId) => getRun(runId).returnValue));

    await expect(
      prisma.staffJobItem.count({ where: { jobId: job.id, status: "clean" } }),
    ).resolves.toBe(3);

    await expect(prisma.staffJob.findUnique({ where: { id: job.id } })).resolves.toMatchObject({
      endedAt: expect.any(Date),
    });
  });
});
