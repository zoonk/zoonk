import { randomUUID } from "node:crypto";
import { findChangedLessons } from "@zoonk/ai/tasks/brands/find-changed-lessons";
import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { listDocumentsOwingChecks } from "@zoonk/core/brands/documents/changed-pages";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { describe, expect, it, vi } from "vitest";
import { FatalError } from "workflow";
import { getRun, start } from "workflow/api";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { brandDocumentCheckWorkflow } from "./document-workflow";
import { startDocumentReading } from "./start-document-reading";

const { files } = vi.hoisted(() => ({
  files: new Map<string, { bytes: Uint8Array; contentType: string }>(),
}));

// Not package exports: mocked by file, as the document's reading imports them.
vi.mock(
  "../../../../../../packages/core/src/library/sources/upload-blob",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    deleteUploadedBlob: vi.fn(async (url: string) => files.delete(url)),
    readUploadedBlob: vi.fn(async (url: string) => {
      const file = files.get(url);
      return file ? { ...file, url } : null;
    }),
  }),
);

/** A PDF has one page of words and one only an eye can read. */
vi.mock(
  "../../../../../../packages/core/src/library/sources/parse-document",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    parseDocument: vi.fn(
      async ({ bytes, contentType }: { bytes: Uint8Array; contentType: string }) =>
        contentType === "application/pdf"
          ? { images: [], pages: 2, text: "Welcome to the shop.\f", visualPages: [1] }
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

async function read(documentId: string) {
  const runId = await startDocumentReading({
    id: documentId,
    input: { documentId },
    revision: Date.now(),
  });

  await getRun(runId).returnValue;

  const { sources, ...document } = await prisma.brandDocument.findUniqueOrThrow({
    include: { sources: { include: { source: true } } },
    where: { id: documentId },
  });

  return { document, text: sources[0]?.source.extractedText ?? null };
}

async function sendFile(url: string) {
  const { answer, organization } = await brandSiteFixture();

  await prisma.subscription.create({
    data: { plan: "brand", referenceId: organization.id, status: "active" },
  });

  const { id } = await prisma.brandDocument.create({
    data: { organizationId: organization.id, origin: "upload", title: "handbook.txt", url },
  });

  return { id, lessonId: answer.lessons[0]?.lesson.id ?? "" };
}

async function replaceFile({ documentId, url }: { documentId: string; url: string }) {
  await prisma.brandDocument.update({
    data: { replacementTitle: "handbook-new.pdf", replacementUrl: url, state: "owed" },
    where: { id: documentId },
  });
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

function failScannedPages() {
  vi.mocked(transcribeMaterial).mockRejectedValue(new FatalError("The page couldn't be read"));
}

describe("a newer file sent in the place of a company's handbook", () => {
  it("changes nothing when one of its pages can't be read, and says so", async () => {
    const sent = recordFailureReports();
    const { documentId, newer, old } = await replacedHandbook();
    failScannedPages();

    await expect(read(documentId)).resolves.toMatchObject({
      document: {
        problem: "pagesUnread",
        replacementUrl: null,
        state: "failed",
        title: "handbook.txt",
        url: old,
      },
      text: POLICY,
    });

    expect([files.has(old), files.has(newer)]).toStrictEqual([true, false]);
    expect(sent).toMatchObject([{ operation: "Reading a company's file failed" }]);
  });

  it("takes its place once every page is read", async () => {
    const { documentId, newer, old } = await replacedHandbook();
    vi.mocked(transcribeMaterial).mockResolvedValue(taskResult({ text: "Approve over 900." }));
    const { document, text } = await read(documentId);

    expect(document).toMatchObject({
      problem: null,
      replacementUrl: null,
      state: "ready",
      title: "handbook-new.pdf",
      url: newer,
    });

    expect(text).toContain("Approve over 900.");
    expect([files.has(old), files.has(newer)]).toStrictEqual([false, true]);
  });

  it("waits its turn when it's sent while another is read", async () => {
    const { documentId, newer, old } = await replacedHandbook();
    const newest = await textFile("Approve every refund yourself.");

    vi.mocked(transcribeMaterial).mockImplementation(async () => {
      await prisma.brandDocument.update({
        data: { replacementUrl: newest, runId: null, state: "owed" },
        where: { id: documentId },
      });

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
      document: { problem: "pagesUnread", state: "failed", url },
      text: null,
    });
  });

  it("is checked again from the saved text after a check failed, without reading the file again", async () => {
    const { id: documentId, lessonId } = await sendFile(await textFile(POLICY));
    await read(documentId);

    const [source, step] = await Promise.all([
      prisma.source.findFirstOrThrow({ where: { brandDocuments: { some: { documentId } } } }),
      prisma.step.findFirstOrThrow({ where: { lessonId, retiredAt: null, staged: false } }),
    ]);

    await prisma.stepSource.create({
      data: { contentHash: source.contentHash, sourceId: source.id, stepId: step.id },
    });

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
      prisma.contentFix.findMany({ where: { status: "proposed", unitId: lessonId } }),
    ).resolves.toHaveLength(1);

    await expect(listDocumentsOwingChecks()).resolves.not.toContain(documentId);
  });
});
