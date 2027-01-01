import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getBillPeriod,
  payingCompany,
} from "../../../../../packages/core/src/_test-utils/company-learner";
import { mockRunRecord } from "../../../mocks/workflow-runtime";
import { getStartMock } from "../_test-utils/start-mock";
import { approvedRewritesWorkflow } from "./approved-rewrites-workflow";
import { lessonContentWorkflow } from "./lesson-content-workflow";

/** A lesson of a paying company, approved to be written again. */
async function approved({ limit }: { limit?: number } = {}) {
  const { answer, organizationId, owner } = await payingCompany({ limit });
  const lessonId = answer.lessons[0]?.lesson.id ?? "";
  const batchId = randomUUID();

  await db
    .insert(tables.contentFixes)
    .values({
      batchId,
      changes: [
        {
          editId: null,
          id: lessonId,
          model: "Lesson",
          op: "rewrite",
          source: { id: randomUUID(), kind: "document", version: "v2" },
          why: null,
        },
      ],
      decidedAt: new Date(),
      effects: [],
      media: [],
      organizationId,
      proposerClientId: "zoonk-updates",
      reason: "Your help center changed.",
      status: "applied",
      unit: "lesson",
      unitId: lessonId,
    });

  const followUp = foundRow(
    await db
      .insert(tables.followUps)
      .values({ input: { batchId }, key: batchId, kind: "rewriteLessons", userId: owner.id })
      .returning(),
  );

  return {
    batchId,
    input: { batchId, followUp: { id: followUp.id, revision: followUp.revision } },
    lessonId,
    organizationId,
  };
}

function isOwed(batchId: string): Promise<boolean> {
  return db
    .$count(tables.followUps, matching.followUps({ key: batchId, kind: "rewriteLessons" }))
    .then((rows) => rows > 0);
}

function listWritings() {
  return getStartMock()
    .mock.calls.filter(([workflow]) => workflow === lessonContentWorkflow)
    .map(([, args]) => (args as [{ lessonId: string; upkeepHoldId: string }])[0]);
}

function setLimit(organizationId: string, dollars: number) {
  return db
    .update(tables.brandSites)
    .set({ monthlyLimitMicros: BigInt(dollars * 1_000_000) })
    .where(eq(tables.brandSites.organizationId, organizationId))
    .returning()
    .then(foundRow);
}

describe(approvedRewritesWorkflow, () => {
  beforeEach(() => {
    getStartMock().mockResolvedValue({ runId: "writing-run" } as never);
    mockRunRecord.mockResolvedValue({ status: "completed", workflowName: "lessonContent" });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("writes on the company's hold, and keeps the lesson when nothing new was written", async () => {
    const { batchId, input, lessonId, organizationId } = await approved();

    await approvedRewritesWorkflow(input);

    const hold = foundRow(await db.query.brandHolds.findFirst({ where: { organizationId } }));

    expect(listWritings()).toMatchObject([{ lessonId, upkeepHoldId: hold.id }]);
    expect(hold.settledAt).not.toBeNull();

    await expect(isOwed(batchId)).resolves.toBe(false);

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });

    await expect(
      db.query.lessons.findFirst({ where: { id: lessonId } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed" });
  });

  it("ends with the lesson open and still owed under a full limit, and writes it once there's room", async () => {
    const { batchId, input, lessonId, organizationId } = await approved({ limit: 49 });

    await approvedRewritesWorkflow(input);

    expect(listWritings()).toStrictEqual([]);
    await expect(isOwed(batchId)).resolves.toBe(true);

    await expect(
      db.query.lessons.findFirst({ where: { id: lessonId } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed" });

    await setLimit(organizationId, 100);
    await approvedRewritesWorkflow(input);

    expect(listWritings()).toHaveLength(1);
    await expect(isOwed(batchId)).resolves.toBe(false);

    await approvedRewritesWorkflow(input);

    expect(listWritings()).toHaveLength(1);
  });

  it("never writes once the company canceled, and leaves the lesson as it was", async () => {
    const { input, lessonId, organizationId } = await approved({ limit: 49 });

    await db
      .update(tables.subscriptions)
      .set({ endedAt: new Date(), status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, organizationId));

    await approvedRewritesWorkflow(input);

    expect(listWritings()).toStrictEqual([]);

    await expect(
      db.query.lessons.findFirst({ where: { id: lessonId } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed" });
  });

  it("writes nothing for a batch nobody approved", async () => {
    const { batchId, input } = await approved();

    await db
      .update(tables.contentFixes)
      .set({ status: "proposed" })
      .where(eq(tables.contentFixes.batchId, batchId));

    await approvedRewritesWorkflow(input);

    expect(listWritings()).toStrictEqual([]);
  });
});
