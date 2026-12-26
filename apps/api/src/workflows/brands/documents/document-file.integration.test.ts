import { randomUUID } from "node:crypto";
import { findChangedLessons } from "@zoonk/ai/tasks/brands/find-changed-lessons";
import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { listDocumentsOwingChecks } from "@zoonk/core/brands/documents/changed-pages";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { FatalError } from "workflow";
import { getRun, start } from "workflow/api";
import { listCharges } from "../../../../../../packages/core/src/_test-utils/company-learner";
import { payingTeam } from "../../../../../../packages/core/src/teams/_test-utils/paying-team";
import { spendOn } from "../../../../../../packages/core/src/teams/_test-utils/spend-on";
import { brandDocumentCheckWorkflow } from "./document-workflow";
import { startDocumentReading } from "./start-document-reading";

const { files, PHOTOS } = vi.hoisted(() => ({
  PHOTOS: 7,
  files: new Map<string, { bytes: Uint8Array; contentType: string }>(),
}));

// Not package exports: mocked by file, as the document's reading imports them.
vi.mock(
  "../../../../../../packages/core/src/library/sources/upload-blob",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    deleteUploadedBlob: vi.fn(async (url: string) => files.delete(url)),
    keepUploadedBlob: vi.fn(),
    readUploadedBlob: vi.fn(async (url: string) => {
      const file = files.get(url);
      return file ? { ...file, url } : null;
    }),
  }),
);

/** A PDF has one page of words and one only an eye can read, or is photos alone. */
vi.mock(
  "../../../../../../packages/core/src/library/sources/parse-document",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    parseDocument: vi.fn(
      async ({ bytes, contentType }: { bytes: Uint8Array; contentType: string }) =>
        contentType === "application/pdf"
          ? {
              images: [],
              pages: 2,
              ...(bytes[0] === PHOTOS
                ? { text: "\f", visualPages: [0, 1] }
                : { text: "Welcome to the shop.\f", visualPages: [1] }),
            }
          : { images: [], pages: null, text: new TextDecoder().decode(bytes) },
    ),
  }),
);

vi.mock("../../../../../../packages/core/src/library/sources/render-pdf-page", () => ({
  renderPdfPage: vi.fn(async () => ({ data: "page", mediaType: "image/jpeg" })),
}));

vi.mock("@zoonk/ai/tasks/material/transcribe-material", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  transcribeMaterial: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/find-changed-lessons", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  findChangedLessons: vi.fn(),
}));

const PDF = "application/pdf";
const POLICY = "Approve refunds over 500 with a manager.";

async function keepFile({ bytes, contentType }: { bytes: Uint8Array; contentType: string }) {
  const pathname = `sources/${randomUUID()}`;
  files.set(pathname, { bytes, contentType });
  return pathname;
}

function textFile(text: string) {
  return keepFile({ bytes: new TextEncoder().encode(text), contentType: "text/plain" });
}

function partlyScanned() {
  return keepFile({ bytes: new Uint8Array([1]), contentType: PDF });
}

async function read(documentId: string, ask: { skipUnread?: boolean } = {}) {
  const runId = await startDocumentReading({
    id: documentId,
    input: { documentId, ...ask },
    revision: Date.now(),
  });

  await getRun(runId).returnValue;

  const { sources, ...document } = foundRow(
    await db.query.brandDocuments.findFirst({
      where: { id: documentId },
      with: { sources: { with: { source: true } } },
    }),
  );

  return { document, text: sources[0]?.source.extractedText ?? null };
}

async function sendFile(url: string) {
  const { answer, organization } = await brandSiteFixture();

  await subscriptionFixture({ plan: "brand", referenceId: organization.id });

  const { id } = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({ organizationId: organization.id, origin: "upload", title: "handbook.txt", url })
      .returning(),
  );

  return { id, lessonId: answer.lessons[0]?.lesson.id ?? "" };
}

async function replaceFile({ documentId, url }: { documentId: string; url: string }) {
  await db
    .update(tables.brandDocuments)
    .set({ replacementTitle: "handbook-new.pdf", replacementUrl: url, state: "owed" })
    .where(eq(tables.brandDocuments.id, documentId));
}

/** A handbook read whole, then a newer one with a scanned page. */
async function replacedHandbook() {
  const old = await textFile(POLICY);
  const { id: documentId } = await sendFile(old);
  await read(documentId);
  const newer = await partlyScanned();
  await replaceFile({ documentId, url: newer });

  return { documentId, newer, old };
}

function readScannedPages(page: { missingWriting: boolean; text: string }) {
  vi.mocked(transcribeMaterial).mockResolvedValue(taskResult(page));
}

function failScannedPages() {
  vi.mocked(transcribeMaterial).mockRejectedValue(new FatalError("The page couldn't be read"));
}

describe("a newer file sent in the place of a company's handbook", () => {
  it.each([
    ["fails", () => failScannedPages()],
    ["is too blurry", () => readScannedPages({ missingWriting: true, text: "" })],
    ["has a sentence that is", () => readScannedPages({ missingWriting: true, text: "Refunds" })],
  ])("changes nothing when one of its pages %s, and says which", async (_, answer) => {
    const { documentId, newer, old } = await replacedHandbook();
    answer();

    await expect(read(documentId)).resolves.toMatchObject({
      document: {
        problem: "pagesUnread",
        replacementUrl: newer,
        state: "failed",
        title: "handbook.txt",
        unreadPages: [2],
        url: old,
      },
      text: POLICY,
    });

    expect(files.has(old)).toBe(true);
  });

  it("takes its place without that page when the company says so, and pays for no page again", async () => {
    const { documentId, newer } = await replacedHandbook();
    readScannedPages({ missingWriting: true, text: "Refunds" });
    await read(documentId);
    vi.mocked(transcribeMaterial).mockClear();

    await expect(read(documentId, { skipUnread: true })).resolves.toMatchObject({
      document: { pagesRead: null, problem: null, state: "ready", unreadPages: [], url: newer },
      text: "Welcome to the shop.\f",
    });

    expect(transcribeMaterial).not.toHaveBeenCalled();
  });

  it("takes its place once every page is read", async () => {
    const { documentId, newer, old } = await replacedHandbook();
    readScannedPages({ missingWriting: false, text: "Approve over 900." });
    const { document, text } = await read(documentId);

    expect(document).toMatchObject({
      problem: null,
      replacementUrl: null,
      state: "ready",
      title: "handbook-new.pdf",
      unreadPages: [],
      url: newer,
    });

    expect(text).toContain("Approve over 900.");
    expect([files.has(old), files.has(newer)]).toStrictEqual([false, true]);
  });

  it("waits its turn when it's sent while another is read", async () => {
    const { documentId, newer, old } = await replacedHandbook();
    const newest = await textFile("Approve every refund yourself.");

    vi.mocked(transcribeMaterial).mockImplementation(async () => {
      await db
        .update(tables.brandDocuments)
        .set({ replacementUrl: newest, runId: null, state: "owed" })
        .where(eq(tables.brandDocuments.id, documentId));

      throw new FatalError("The page couldn't be read");
    });

    await expect(read(documentId)).resolves.toMatchObject({
      document: { problem: null, replacementUrl: newest, state: "owed", url: old },
      text: POLICY,
    });

    expect(files.has(newer)).toBe(false);

    await expect(read(documentId)).resolves.toMatchObject({
      document: { state: "ready", url: newest },
      text: "Approve every refund yourself.",
    });
  });
});

describe("what a company's file teaches", () => {
  it("is nothing while a page of its first one is missing", async () => {
    const url = await partlyScanned();
    const { id: documentId } = await sendFile(url);
    failScannedPages();

    await expect(read(documentId)).resolves.toMatchObject({
      document: { problem: "pagesUnread", state: "failed", unreadPages: [2], url },
      text: null,
    });
  });

  it("is checked again from the saved text after a check failed, without reading the file again", async () => {
    const { id: documentId, lessonId } = await sendFile(await textFile(POLICY));
    await read(documentId);

    const [source, step] = await Promise.all([
      db.query.sources.findFirst({ where: { brandDocuments: { documentId } } }).then(foundRow),
      db.query.steps
        .findFirst({ where: { lessonId, retiredAt: { isNull: true }, staged: false } })
        .then(foundRow),
    ]);

    await db
      .insert(tables.stepSources)
      .values({ contentHash: source.contentHash, sourceId: source.id, stepId: step.id });

    const newer = await textFile("Approve refunds over 900 with a manager.");
    await replaceFile({ documentId, url: newer });
    vi.mocked(findChangedLessons).mockRejectedValue(new FatalError("The model is down"));

    await expect(read(documentId)).rejects.toThrow("The model is down");
    await expect(listDocumentsOwingChecks()).resolves.toContain(documentId);

    files.delete(newer);

    vi.mocked(findChangedLessons).mockResolvedValue(
      taskResult({ changed: [{ lesson: 1, reason: "The limit is 900 now." }] }),
    );

    const run = await start(brandDocumentCheckWorkflow, [{ documentId }]);
    await run.returnValue;

    await expect(
      db.query.contentFixes.findMany({ where: { status: "proposed", unitId: lessonId } }),
    ).resolves.toHaveLength(1);

    await expect(listDocumentsOwingChecks()).resolves.not.toContain(documentId);
  });
});

describe("what reading a scan costs a company of Teams", () => {
  it.each([
    ["nothing when its pages say nothing", "", []],
    ["its pages once they're kept", "Lift with your knees.", [{ amountMicros: 1200n }]],
  ])("is %s", async (_, text, charges) => {
    const { organizationId } = await payingTeam();
    const url = await keepFile({ bytes: new Uint8Array([PHOTOS]), contentType: PDF });

    vi.mocked(transcribeMaterial).mockImplementation(async ({ analytics }) => {
      await spendOn(analytics?.holdId ?? "", 600);
      return taskResult({ missingWriting: false, text });
    });

    const { id } = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({ audience: "team", organizationId, origin: "upload", title: "scan.pdf", url })
        .returning(),
    );

    const { document } = await read(id);

    expect(document.state).toBe(text ? "ready" : "failed");
    await expect(listCharges(organizationId)).resolves.toMatchObject(charges);
  });
});
