import { findChangedLessons } from "@zoonk/ai/tasks/brands/find-changed-lessons";
import { type BrandDocument, type Source, db, eq, foundRow, tables } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { companyWorld } from "../../_test-utils/company-world";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { REWRITE_CLIENT } from "../changes/_utils/rewrite-client";
import { listChangedPages, loadChangedPage } from "./changed-pages";
import { findLessonsToRewrite } from "./find-lessons-to-rewrite";
import { type CheckedPage, proposeDocumentRewrites } from "./propose-rewrites";
import { saveDocumentPages } from "./save-document-pages";

function answer(changed: { lesson: number; reason: string }[]) {
  vi.mocked(findChangedLessons).mockResolvedValue(taskResult({ changed }));
}

const RUN = "reading";

function page(name: string, text: string) {
  return {
    contentHash: text,
    mimeType: "text/html",
    text,
    title: name,
    url: `https://halden.example/help/${name}`,
  };
}

async function teachFrom({ lessonId, source }: { lessonId: string; source: Source }) {
  const step = foundRow(await db.query.steps.findFirst({ where: { lessonId, ...CURRENT_STEPS } }));

  await db
    .insert(tables.stepSources)
    .values({ contentHash: source.contentHash, sourceId: source.id, stepId: step.id });
}

/** Two lessons, each written from a page of its own. */
async function taughtDocument(document: Partial<Pick<BrandDocument, "audience" | "title">> = {}) {
  const world = await companyWorld();
  const documentId = world.document.id;

  await db
    .update(tables.brandDocuments)
    .set({ ...document, runId: RUN })
    .where(eq(tables.brandDocuments.id, documentId));

  await saveDocumentPages({
    documentId,
    pages: [page("refunds", "Refunds take 30 days."), page("chain", "Clean it monthly.")],
    runId: RUN,
  });

  const sources = await db.query.sources.findMany({
    orderBy: { title: "desc" },
    where: { brandDocuments: { documentId } },
  });

  const [refunds, chain] = sources;

  if (!refunds || !chain) {
    throw new Error("Expected two pages");
  }

  await teachFrom({ lessonId: world.lessonId, source: refunds });
  await teachFrom({ lessonId: world.otherLessonId, source: chain });
  return { ...world, chain, documentId, refunds };
}

/** What a reading does once its pages are saved. */
async function checkLessons(documentId: string) {
  const sourceIds = await listChangedPages(documentId);
  const pages: CheckedPage[] = [];

  for (const sourceId of sourceIds) {
    // oxlint-disable-next-line no-await-in-loop -- Each page's answer is its own.
    const changed = await loadChangedPage(sourceId);

    if (changed) {
      const { lessonIds, ...rest } = changed;
      // oxlint-disable-next-line no-await-in-loop -- Each page's answer is its own.
      const rewrites = await findLessonsToRewrite({ lessonIds, page: rest, workflowRunId: "run" });
      pages.push({ ...changed, rewrites });
    }
  }

  await proposeDocumentRewrites({ documentId, pages });
}

async function waitingFor(organizationId: string) {
  const fixes = await db.query.contentFixes.findMany({
    orderBy: { id: "asc" },
    where: { organizationId, proposerClientId: REWRITE_CLIENT, status: "proposed" },
  });

  return fixes.map(({ changes, reason, unitId }) => ({ changes, reason, unitId }));
}

const change = (documentId: string, ...pages: ReturnType<typeof page>[]) =>
  saveDocumentPages({ documentId, pages, runId: RUN });

describe("a page its lessons were written from changes", () => {
  it("asks the company about the lesson it made wrong, and rewrites nothing by itself", async () => {
    const { documentId, lessonId, organizationId } = await taughtDocument();
    await change(documentId, page("refunds", "Refunds take 20 days."));
    answer([{ lesson: 1, reason: "Refunds now take 20 days, not 30." }]);
    await checkLessons(documentId);

    expect(findChangedLessons).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        changes: "- Refunds take 30 days.\n+ Refunds take 20 days.",
        page: "refunds",
      }),
    );

    await expect(waitingFor(organizationId)).resolves.toMatchObject([
      { changes: [{ op: "rewrite", why: "Refunds now take 20 days, not 30." }], unitId: lessonId },
    ]);

    await expect(db.query.lessons.findFirst({ where: { id: lessonId } })).resolves.toMatchObject({
      contentStatus: "completed",
    });
  });

  it("never asks about a lesson on the company's page, which only a person changes", async () => {
    const { courseId, documentId, organizationId, product } = await taughtDocument();

    await db
      .insert(tables.academyCourses)
      .values({ courseId, kind: "howTo", language: "en", position: 0, productId: product.id });

    await change(documentId, page("refunds", "Refunds take 20 days."));
    await checkLessons(documentId);

    expect(findChangedLessons).not.toHaveBeenCalled();
    await expect(waitingFor(organizationId)).resolves.toStrictEqual([]);
  });

  it("says nothing of what a team's document holds, which a connected AI tool would read", async () => {
    const { documentId, lessonId, organizationId } = await taughtDocument({
      audience: "team",
      title: "Severance terms",
    });

    await change(documentId, page("refunds", "Refunds take 20 days."));
    answer([{ lesson: 1, reason: "Refunds now take 20 days, not 30." }]);
    await checkLessons(documentId);

    const waiting = await waitingFor(organizationId);

    expect(waiting).toMatchObject([{ unitId: lessonId }]);
    expect(JSON.stringify(waiting)).not.toMatch(/Severance|20 days/u);
  });

  it("costs nothing when no lesson read the page, or none changed", async () => {
    const { documentId } = await taughtDocument();
    await change(documentId, page("brakes", "Check the pads."));

    await change(
      documentId,
      page("brakes", "Check the pads weekly."),
      page("chain", "Clean it monthly."),
    );

    await checkLessons(documentId);

    expect(findChangedLessons).not.toHaveBeenCalled();
    await expect(listChangedPages(documentId)).resolves.toStrictEqual([]);
  });

  it("keeps an undecided lesson waiting when another page changes within the hour", async () => {
    const { documentId, lessonId, organizationId, otherLessonId } = await taughtDocument();
    await change(documentId, page("refunds", "Refunds take 20 days."));
    answer([{ lesson: 1, reason: "Refunds now take 20 days, not 30." }]);
    await checkLessons(documentId);

    await change(documentId, page("chain", "Clean it weekly."));
    answer([{ lesson: 1, reason: "Clean the chain every week, not every month." }]);

    await checkLessons(documentId);

    const waiting = await waitingFor(organizationId);

    expect(new Set(waiting.map((fix) => fix.unitId))).toStrictEqual(
      new Set([lessonId, otherLessonId]),
    );
  });

  it("asks once, with the newest words, about a page that changes twice", async () => {
    const { documentId, organizationId } = await taughtDocument();

    for (const days of [20, 10]) {
      // oxlint-disable-next-line no-await-in-loop -- The second change comes after the first was asked about.
      await change(documentId, page("refunds", `Refunds take ${days} days.`));
      answer([{ lesson: 1, reason: `Refunds now take ${days} days.` }]);
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await checkLessons(documentId);
    }

    await expect(waitingFor(organizationId)).resolves.toMatchObject([
      { changes: [{ why: "Refunds now take 10 days." }] },
    ]);
  });

  it("doesn't ask again about a lesson the change left right", async () => {
    const { documentId, organizationId, refunds } = await taughtDocument();
    await change(documentId, page("refunds", "Refunds take 30 days. We reply fast."));
    answer([]);
    await checkLessons(documentId);

    await expect(waitingFor(organizationId)).resolves.toStrictEqual([]);

    await expect(
      db.query.stepSources.findFirst({ where: { sourceId: refunds.id } }),
    ).resolves.toMatchObject({ contentHash: "Refunds take 30 days. We reply fast." });
  });
});
