import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { productFixture, productReleaseFixture } from "@zoonk/testing/fixtures/products";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signBrandChanges, signInAs, signInWithPasskey } from "../../_test-utils/brand-member";
import { readCompanyView } from "../../_test-utils/company-view";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import {
  claimLibraryGeneration,
  finishLibraryGeneration,
} from "../../library/claims/generation-claim";
import { loadCourseRelease } from "../../library/products/course-release";
import { loadApprovedRewrites, openLessonRewrite, restoreEarlierLesson } from "./approved-rewrites";
import { approveBrandChanges, rejectBrandChanges } from "./decide-brand-changes";
import { getBrandChangeReview } from "./get-brand-change-review";
import { listBrandChanges } from "./list-brand-changes";
import { proposeCourseRelease, proposeLessonRewrites } from "./propose-lesson-rewrites";
import { publishBrandChanges } from "./publish-brand-changes";

function documentChanged(world: CompanyWorld, version = "v2", lessonIds = [world.lessonId]) {
  return proposeLessonRewrites({
    lessons: lessonIds.map((id) => ({ id, why: "Refunds now take 5 days." })),
    organizationId: world.organizationId,
    reason: "Your help center changed.",
    source: { id: world.document.id, kind: "document", version },
  });
}

function batchOf(result: { batchId: string } | { status: "nothing" }): string {
  if (!("batchId" in result)) {
    throw new Error("Expected a proposal");
  }

  return result.batchId;
}

async function approve(world: CompanyWorld, batchId: string) {
  const { organizationId, owner } = world;
  const key = await signInWithPasskey(owner);
  return approveBrandChanges(await signBrandChanges({ batchId, key, organizationId }));
}

async function editByHand({ lessonId, organizationId, owner }: CompanyWorld) {
  await signInAs(owner);

  return publishBrandChanges({
    input: {
      fixes: [{ changes: [{ id: lessonId, model: "Lesson", set: { title: "Pay me now" } }] }],
    },
    organizationId,
  });
}

function rewritesOwed(batchId: string) {
  return db.$count(tables.followUps, matching.followUps({ key: batchId, kind: "rewriteLessons" }));
}

async function approvedRewrite() {
  const world = await companyWorld();
  const batchId = batchOf(await documentChanged(world));
  await approve(world, batchId);
  const approved = await loadApprovedRewrites(batchId);
  const fixId = approved.lessons[0]?.fixId ?? "";
  return { rewrite: { fixId, lessonId: world.lessonId }, world };
}

async function releasedProduct() {
  const world = await companyWorld();
  const { courseId, organizationId } = world;
  const page = await sourceFixture({ extractedText: "Version 2 moves export." });
  const product = await productFixture({ organizationId, releasesSourceId: page.id });

  const [first, second] = await Promise.all(
    ["2025-01-10", "2026-01-10"].map((date, index) =>
      productReleaseFixture({
        name: `Ledger ${index + 1}`,
        productId: product.id,
        releasedAt: new Date(date),
      }),
    ),
  );

  const learner = await userFixture();

  await Promise.all([
    db
      .update(tables.courses)
      .set({ productId: product.id, productReleaseId: first?.id })
      .where(eq(tables.courses.id, courseId)),
    goalFixture({ primaryCourseId: courseId, userId: learner.id }),
  ]);

  const proposed = await proposeCourseRelease({
    comparison: {
      changes: [{ lessonId: world.lessonId, what: "Export moved to a panel." }],
      keptLessonIds: [world.otherLessonId],
      page: { contentHash: page.contentHash, sourceId: page.id },
      provenance: generatedProvenance({ generatedAt: new Date() }),
      release: "Ledger 2",
      whatsNew: null,
    },
    courseId,
    fromReleaseId: first?.id ?? null,
    organizationId,
    toReleaseId: second?.id ?? "",
  });

  return { batchId: batchOf(proposed), courseId, organizationId, second, world };
}

describe(proposeLessonRewrites, () => {
  it("asks once for each version, and a newer one takes the older one's place", async () => {
    const world = await companyWorld();
    const [first, again] = await Promise.all([documentChanged(world), documentChanged(world)]);
    const newer = await documentChanged(world, "v3");

    expect(batchOf(again)).toBe(batchOf(first));
    expect(batchOf(newer)).not.toBe(batchOf(first));

    await expect(
      db.query.contentFixes.findMany({
        columns: { proposerId: true, status: true },
        orderBy: { id: "asc" },
        where: { organizationId: world.organizationId },
      }),
    ).resolves.toStrictEqual([
      { proposerId: null, status: "withdrawn" },
      { proposerId: null, status: "proposed" },
    ]);
  });

  it("replaces only the lessons a newer change names, and leaves the others waiting", async () => {
    const world = await companyWorld();
    const { lessonId, otherLessonId } = world;
    const monday = batchOf(await documentChanged(world, "v2", [lessonId, otherLessonId]));
    const tuesday = batchOf(await documentChanged(world, "v3", [otherLessonId]));
    await signInAs(world.owner);

    const [older, newer] = await Promise.all(
      [monday, tuesday].map((batchId) => getBrandChangeReview({ batchId })),
    );

    const fixes = await db.query.contentFixes.findMany({
      orderBy: { id: "asc" },
      where: { organizationId: world.organizationId },
    });

    expect(fixes.map(({ status, unitId }) => ({ status, unitId }))).toStrictEqual([
      { status: "proposed", unitId: lessonId },
      { status: "withdrawn", unitId: otherLessonId },
      { status: "proposed", unitId: otherLessonId },
    ]);

    expect(older).toMatchObject({ costCents: 60, waitingIds: [fixes[0]?.id] });
    expect(newer).toMatchObject({ costCents: 60, waitingIds: [fixes[2]?.id] });
  });

  it("asks only about the company's own lessons, and only a company that subscribes", async () => {
    const [world, other, unpaid] = await Promise.all([
      companyWorld(),
      companyWorld(),
      companyWorld(),
    ]);

    await db
      .delete(tables.subscriptions)
      .where(eq(tables.subscriptions.referenceId, unpaid.organizationId));

    await documentChanged(world, "v2", [other.lessonId, world.lessonId, randomUUID()]);

    await expect(documentChanged(world, "v3", [other.lessonId])).resolves.toStrictEqual({
      status: "nothing",
    });

    await expect(documentChanged(unpaid)).resolves.toStrictEqual({ status: "nothing" });

    await expect(
      db.query.contentFixes.findMany({
        columns: { unitId: true },
        where: { organizationId: { in: [other.organizationId, world.organizationId] } },
      }),
    ).resolves.toStrictEqual([{ unitId: world.lessonId }]);
  });

  it("starts nothing until an admin approves", async () => {
    const world = await companyWorld();
    const batchId = batchOf(await documentChanged(world));

    await expect(loadApprovedRewrites(batchId)).resolves.toStrictEqual({
      lessons: [],
      release: null,
    });

    await expect(approve(world, batchId)).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
      status: "decided",
    });

    await expect(rewritesOwed(batchId)).resolves.toBe(1);
    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({ canUndo: false });

    await expect(
      listBrandChanges({ organizationId: world.organizationId, show: "history" }),
    ).resolves.toMatchObject({ changes: [{ canUndo: false, kind: "rewrite" }] });

    await expect(loadApprovedRewrites(batchId)).resolves.toMatchObject({
      lessons: [{ lessonId: world.lessonId }],
      release: null,
    });
  });

  it("says a lesson was edited by hand, and never replaces an edit made after it asked", async () => {
    const world = await companyWorld();
    await editByHand(world);
    const batchId = batchOf(await documentChanged(world));

    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [{ items: [{ editedByCompany: true, why: "Refunds now take 5 days." }] }],
      proposer: null,
    });

    const { organizationId, owner } = world;
    const key = await signInWithPasskey(owner);
    const signed = await signBrandChanges({ batchId, key, organizationId });

    await publishBrandChanges({
      input: {
        fixes: [{ changes: [{ id: world.lessonId, model: "Lesson", set: { title: "Again" } }] }],
      },
      organizationId,
    });

    await expect(approveBrandChanges(signed)).resolves.toMatchObject({
      fixes: [{ status: "stale" }],
    });

    await expect(rewritesOwed(batchId)).resolves.toBe(0);
  });
});

describe(openLessonRewrite, () => {
  it("puts back every screen and question when nothing new was written", async () => {
    const { rewrite, world } = await approvedRewrite();
    const { lessonId } = world;
    const before = await readCompanyView(world);
    const earlier = await openLessonRewrite(rewrite);

    await expect(openLessonRewrite(rewrite)).resolves.toStrictEqual(earlier);

    if (!earlier) {
      throw new Error("Expected the lesson to open");
    }

    const claim = { id: lessonId, target: "lessonContent", workflowRunId: "writing" } as const;
    await claimLibraryGeneration(claim);

    await expect(readCompanyView(world)).resolves.not.toStrictEqual(before);

    await finishLibraryGeneration({ ...claim, status: "failed" });

    await expect(restoreEarlierLesson({ earlier, lessonId })).resolves.toBe(true);
    await expect(readCompanyView(world)).resolves.toStrictEqual(before);

    await expect(
      db.query.lessons.findFirst({ where: { id: lessonId } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed" });
  });

  it("leaves a lesson the company changed while it waited for room", async () => {
    const { rewrite, world } = await approvedRewrite();
    await editByHand(world);

    await expect(openLessonRewrite(rewrite)).resolves.toBeNull();
  });
});

describe(proposeCourseRelease, () => {
  it("waits for the company, then moves the course with only the approved lessons to write", async () => {
    const { batchId, courseId, second, world } = await releasedProduct();

    await expect(loadCourseRelease({ courseId })).resolves.toStrictEqual({
      status: "awaitingApproval",
    });

    await approve(world, batchId);

    await expect(loadCourseRelease({ courseId })).resolves.toStrictEqual({ status: "approved" });

    const approved = await loadApprovedRewrites(batchId);

    expect(approved).toMatchObject({
      lessons: [{ lessonId: world.lessonId }],
      release: { courseId, toReleaseId: second?.id },
    });

    expect(approved.release?.comparison.keptLessonIds).toContain(world.lessonId);
    await expect(rewritesOwed(batchId)).resolves.toBe(1);

    await db
      .update(tables.courses)
      .set({ productReleaseId: second?.id })
      .where(eq(tables.courses.id, courseId));

    await expect(loadApprovedRewrites(batchId)).resolves.toMatchObject({
      lessons: [{ lessonId: world.lessonId }],
      release: null,
    });
  });

  it("never asks again about a release the company turned down", async () => {
    const { batchId, courseId, organizationId, world } = await releasedProduct();
    await signInAs(world.owner);
    await rejectBrandChanges({ batchId, organizationId });

    await expect(loadCourseRelease({ courseId })).resolves.toStrictEqual({ status: "current" });
  });
});
