import { randomUUID } from "node:crypto";
import { found, prisma } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sleep } from "workflow";
import {
  getBillPeriod,
  payingCompany,
  setAiPrice,
} from "../../../../../packages/core/src/_test-utils/company-learner";
import { mockRunRecord } from "../../../mocks/workflow-runtime";
import { getStartMock } from "../_test-utils/start-mock";
import { approvedRewritesWorkflow } from "./approved-rewrites-workflow";
import { lessonContentWorkflow } from "./lesson-content-workflow";

/** A lesson of a paying company, approved to be written again. */
async function approved({ limit }: { limit?: number } = {}) {
  const { answer, organizationId } = await payingCompany({ limit });
  const lessonId = answer.lessons[0]?.lesson.id ?? "";
  const batchId = randomUUID();

  await prisma.orm.public.ContentFix.create({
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
    .map(([, args]) => (args as [{ lessonId: string; upkeepHoldId: string }])[0]);
}

function setLimit(organizationId: string, dollars: number) {
  return found(
    prisma.orm.public.BrandSite.where({ organizationId }).updateAll({
      monthlyLimitMicros: BigInt(dollars * 1_000_000),
    }),
  );
}

describe(approvedRewritesWorkflow, () => {
  beforeEach(() => {
    setAiPrice();
    getStartMock().mockResolvedValue({ runId: "writing-run" } as never);
    mockRunRecord.mockResolvedValue({ status: "completed", workflowName: "lessonContent" });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("writes on the company's hold, and keeps the lesson when nothing new was written", async () => {
    const { batchId, lessonId, organizationId } = await approved();

    await approvedRewritesWorkflow({ batchId });

    const hold = await prisma.orm.public.BrandHold.where({ organizationId }).firstOrThrow();

    expect(listWritings()).toMatchObject([{ lessonId, upkeepHoldId: hold.id }]);
    expect(hold.settledAt).not.toBeNull();

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });

    await expect(
      prisma.orm.public.Lesson.where({ id: lessonId }).firstOrThrow(),
    ).resolves.toMatchObject({ contentStatus: "completed" });
  });

  it("waits for room under a full limit, with the lesson open meanwhile", async () => {
    const { batchId, lessonId, organizationId } = await approved({ limit: 49 });
    const whileWaiting: unknown[] = [];

    vi.mocked(sleep as (duration: string) => Promise<void>).mockImplementation(async () => {
      whileWaiting.push(
        await prisma.orm.public.Lesson.where({ id: lessonId }).select("contentStatus").first(),
        listWritings().length,
      );

      await setLimit(organizationId, 100);
    });

    await approvedRewritesWorkflow({ batchId });

    expect(whileWaiting).toStrictEqual([{ contentStatus: "completed" }, 0]);
    expect(listWritings()).toHaveLength(1);
  });

  it("never writes once the company canceled, and leaves the lesson as it was", async () => {
    const { batchId, lessonId, organizationId } = await approved({ limit: 49 });

    await prisma.orm.public.Subscription.where({ referenceId: organizationId }).updateAndCount({
      endedAt: new Date(),
      status: "canceled",
    });

    await approvedRewritesWorkflow({ batchId });

    expect(listWritings()).toStrictEqual([]);

    await expect(
      prisma.orm.public.Lesson.where({ id: lessonId }).firstOrThrow(),
    ).resolves.toMatchObject({ contentStatus: "completed" });
  });

  it("writes nothing for a batch nobody approved", async () => {
    const { batchId } = await approved();
    await prisma.orm.public.ContentFix.where({ batchId }).updateAndCount({ status: "proposed" });

    await approvedRewritesWorkflow({ batchId });

    expect(listWritings()).toStrictEqual([]);
  });
});
