import { randomUUID } from "node:crypto";
import { db, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { appliedFixFixture } from "../../content-fixes/_test-utils/applied-fix";
import { listBrandChanges } from "./list-brand-changes";
import { proposeBrandChanges } from "./propose-brand-changes";
import { publishBrandChanges } from "./publish-brand-changes";

const rename = (world: CompanyWorld, title: string) => ({
  fixes: [
    { changes: [{ id: world.lessonId, model: "Lesson", set: { title } }] },
    { changes: [{ id: world.chapterId, model: "Chapter", set: { title } }] },
  ],
});

async function history({ organizationId }: CompanyWorld) {
  const list = await listBrandChanges({ organizationId, show: "history" });

  if (list.status !== "ready") {
    throw new Error(`Expected a list, got ${list.status}`);
  }

  return list;
}

describe(listBrandChanges, () => {
  it("shows a company its own changes and staff's to its content, and nothing of another's", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    const { organizationId } = world;

    await signInAs(other.owner);

    await publishBrandChanges({
      input: rename(other, "Theirs"),
      organizationId: other.organizationId,
    });

    await signInAs(world.owner);
    await publishBrandChanges({ input: rename(world, "Ours"), organizationId });
    await proposeBrandChanges({ input: rename(world, "Waiting"), organizationId });

    const staff = await appliedFixFixture({ changes: [], unit: "course", unitId: world.courseId });
    await appliedFixFixture({ changes: [], unit: "course", unitId: other.courseId });

    // The same correction, of another of its lessons and of another company's.
    await db.insert(tables.contentFixes).values(
      [world.lessonId, other.lessonId].map((unitId) => {
        const { id: _id, ...fix } = staff;
        return { ...fix, unit: "lesson" as const, unitId };
      }),
    );

    const done = await history(world);

    expect(done.changes).toMatchObject([
      {
        batchId: null,
        changed: [{ unit: "course" }, { unit: "lesson" }],
        proposer: null,
        reason: "",
      },
      { changed: [{ title: "Ours" }, { title: "Ours" }], isYours: true, statuses: ["applied"] },
    ]);

    await expect(listBrandChanges({ organizationId, show: "waiting" })).resolves.toMatchObject({
      changes: [{ firstWords: { after: "Waiting", before: "Ours" }, statuses: ["proposed"] }],
    });

    await expect(
      listBrandChanges({ organizationId: other.organizationId, show: "history" }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("pages through every batch once, whole", async () => {
    const world = await companyWorld();
    const { organizationId } = world;
    await signInAs(world.owner);

    const batches = Array.from({ length: 31 }, () => randomUUID());

    await db
      .insert(tables.contentFixes)
      .values(
        [...batches, ...batches].map((batchId) => ({
          batchId,
          changes: [],
          effects: [],
          media: [],
          organizationId,
          proposerClientId: "dashboard",
          reason: "",
          status: "applied" as const,
          unit: "course" as const,
          unitId: world.courseId,
        })),
      );

    const first = await history(world);

    const rest = await listBrandChanges({
      after: first.next ?? "",
      organizationId,
      show: "history",
    });

    const seen = [first, rest].flatMap((page) =>
      page.status === "ready" ? page.changes.map((change) => change.batchId) : [],
    );

    expect(seen).toHaveLength(batches.length);
    expect(new Set(seen)).toStrictEqual(new Set(batches));
  });

  it("says what happened to a job instead of showing its stored values as words", async () => {
    const world = await companyWorld();
    const { organizationId } = world;
    await signInAs(world.owner);

    const changes = [
      { create: { applyUrl: "https://jobs.example/2", title: "Buyer" }, model: "BrandOpening" },
      { id: world.opening.id, model: "BrandOpening", set: { status: "closed" } },
      { id: world.opening.id, model: "BrandOpening", set: { title: "Support lead" } },
    ];

    for (const change of changes) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- The history keeps their order.
      await publishBrandChanges({ input: { fixes: [{ changes: [change] }] }, organizationId });
    }

    await expect(history(world)).resolves.toMatchObject({
      changes: [
        { firstWords: { after: "Support lead" }, setting: null },
        { firstWords: null, setting: { part: "status", value: "closed" } },
        { changed: [{ title: "Buyer" }], firstWords: null, kind: "created" },
      ],
    });
  });
});
