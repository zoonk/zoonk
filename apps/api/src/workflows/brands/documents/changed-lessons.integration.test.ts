import { randomUUID } from "node:crypto";
import { findChangedLessons } from "@zoonk/ai/tasks/brands/find-changed-lessons";
import { asc, db, foundRow, inArray, tables } from "@zoonk/db";
import { brandSiteFixture, companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { brandDocumentCheckWorkflow } from "./document-workflow";

vi.mock("@zoonk/ai/tasks/brands/find-changed-lessons", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  findChangedLessons: vi.fn(),
}));

const LESSONS = 100;

/** A page every lesson of a course was written from, which says something new. */
async function changedPage() {
  const { organization } = await brandSiteFixture();
  const organizationId = organization.id;

  const [{ lessons }, source, document] = await Promise.all([
    companyCourseFixture({ lessons: LESSONS, organizationId }),
    sourceFixture({
      contentHash: randomUUID(),
      organizationId,
      unnoticedChangedAt: new Date(),
      unnoticedChanges: "- Refunds take 30 days.\n+ Refunds take 20 days.",
    }),
    db
      .insert(tables.brandDocuments)
      .values({ organizationId, origin: "site", state: "ready", title: "Help" })
      .returning()
      .then(foundRow),
  ]);

  const steps = await db
    .selectDistinctOn([tables.steps.lessonId])
    .from(tables.steps)
    .where(
      inArray(
        tables.steps.lessonId,
        lessons.map(({ lesson }) => lesson.id),
      ),
    )
    .orderBy(asc(tables.steps.lessonId), asc(tables.steps.id));

  await db
    .insert(tables.brandDocumentSources)
    .values({ documentId: document.id, sourceId: source.id });

  if (steps.length > 0) {
    await db
      .insert(tables.stepSources)
      .values(
        steps.map((step) => ({ contentHash: "older", sourceId: source.id, stepId: step.id })),
      );
  }

  return { documentId: document.id, sourceId: source.id };
}

describe("a changed page many lessons were written from", () => {
  it("asks about every lesson, a few at a time", async () => {
    const { documentId, sourceId } = await changedPage();
    const load = { asked: 0, most: 0, running: 0 };

    vi.mocked(findChangedLessons).mockImplementation(async ({ lessons }) => {
      load.asked += lessons.length;
      load.running += 1;
      load.most = Math.max(load.most, load.running);

      await new Promise((resolve) => {
        setTimeout(resolve, 300);
      });

      load.running -= 1;
      return taskResult({ changed: [] });
    });

    const run = await start(brandDocumentCheckWorkflow, [{ documentId }]);
    await run.returnValue;

    expect(load.asked).toBe(LESSONS);
    expect(load.most).toBeLessThanOrEqual(5);

    await expect(
      db.query.sources.findFirst({ where: { id: sourceId } }).then(foundRow),
    ).resolves.toMatchObject({ unnoticedChangedAt: null });
  });
});
