import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getBillPeriod,
  payingCompany,
} from "../../../../../packages/core/src/_test-utils/company-learner";
import { mockRunRecord } from "../../../mocks/workflow-runtime";
import { getStartMock } from "../_test-utils/start-mock";
import { type LessonPayer } from "../brands/pay-lesson";
import { approvedRewritesWorkflow } from "./approved-rewrites-workflow";
import { lessonContentWorkflow } from "./lesson-content-workflow";

/** A lesson of a paying company, approved to be written again. */
async function approved({ limit }: { limit?: number } = {}) {
  const { answer, organizationId } = await payingCompany({ limit });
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

  return { batchId, lessonId, organizationId };
}

function listWritings() {
  return getStartMock()
    .mock.calls.filter(([workflow]) => workflow === lessonContentWorkflow)
    .map(([, args]) => (args as [{ lessonId: string; payer: LessonPayer }])[0]);
}

/** Nothing was written, and people still open the lesson they had. */
const LEFT_OPEN = { contentStatus: "completed", writings: 0 };

async function readOutcome(lessonId: string) {
  const { contentStatus } = foundRow(await db.query.lessons.findFirst({ where: { id: lessonId } }));

  return { contentStatus, writings: listWritings().length };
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
    const { batchId, lessonId, organizationId } = await approved();

    await approvedRewritesWorkflow({ batchId });

    const hold = foundRow(await db.query.brandHolds.findFirst({ where: { organizationId } }));

    expect(listWritings()).toMatchObject([{ lessonId, payer: { holdId: hold.id } }]);
    expect(hold.settledAt).not.toBeNull();

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });

    await expect(
      db.query.lessons.findFirst({ where: { id: lessonId } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed" });
  });

  it("ends with the lesson open under a full limit, and a later run with room writes it once", async () => {
    const { batchId, lessonId, organizationId } = await approved({ limit: 49 });

    await approvedRewritesWorkflow({ batchId });

    await expect(readOutcome(lessonId)).resolves.toStrictEqual(LEFT_OPEN);

    await setLimit(organizationId, 100);
    await approvedRewritesWorkflow({ batchId });
    await approvedRewritesWorkflow({ batchId });

    expect(listWritings()).toHaveLength(1);
  });

  it("puts the lesson back when the apps can't be told it closed", async () => {
    vi.stubEnv("ZOONK_APP", "api");
    const { batchId, lessonId } = await approved();
    getStartMock().mockRejectedValueOnce(new Error("Workflow start failed"));

    await approvedRewritesWorkflow({ batchId });

    await expect(readOutcome(lessonId)).resolves.toStrictEqual(LEFT_OPEN);
  });

  it("never writes once the company canceled, and leaves the lesson as it was", async () => {
    const { batchId, lessonId, organizationId } = await approved({ limit: 49 });

    await db
      .update(tables.subscriptions)
      .set({ endedAt: new Date(), status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, organizationId));

    await approvedRewritesWorkflow({ batchId });

    await expect(readOutcome(lessonId)).resolves.toStrictEqual(LEFT_OPEN);
  });

  it("writes nothing for a batch nobody approved", async () => {
    const { batchId } = await approved();

    await db
      .update(tables.contentFixes)
      .set({ status: "proposed" })
      .where(eq(tables.contentFixes.batchId, batchId));

    await approvedRewritesWorkflow({ batchId });

    expect(listWritings()).toStrictEqual([]);
  });
});
