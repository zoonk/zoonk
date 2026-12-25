import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { describe, expect, it, vi } from "vitest";
import { FatalError } from "workflow";
import { getRun } from "workflow/api";
import { taskResult } from "../_test-utils/recorded-outputs";
import { startUploadReading } from "./read-upload-workflow";

// Not package exports: mocked by file, as read-upload-pages imports them.
vi.mock("../../../../../packages/core/src/library/sources/upload-blob", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readUploadedBlob: vi.fn(async (url: string) => ({
    bytes: new Uint8Array([1]),
    contentType: "application/pdf",
    url,
  })),
}));

vi.mock("../../../../../packages/core/src/library/sources/render-pdf-page", () => ({
  renderPdfPage: vi.fn(async ({ index }: { index: number }) => ({
    data: String(index),
    mediaType: "image/jpeg",
  })),
}));

vi.mock("@zoonk/ai/tasks/material/transcribe-material", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  transcribeMaterial: vi.fn(),
}));

async function owedUpload(visualPages = [0, 1]) {
  const owner = await userFixture();

  return sourceFixture({
    blobUrl: `https://blob.test/${crypto.randomUUID()}.pdf`,
    extractedText: "\f".repeat(visualPages.length - 1),
    kind: "upload",
    mimeType: "application/pdf",
    ownerId: owner.id,
    readState: "owed",
    structure: { images: 0, pages: visualPages.length, topic: null, visualPages },
    visibility: "private",
  });
}

/** The second page can't be read; `meanwhile` runs while the first is read. */
function failSecondPage(meanwhile: () => Promise<unknown> = async () => null) {
  vi.mocked(transcribeMaterial).mockImplementation(async ({ image }) => {
    if (image.data === "1") {
      throw new FatalError("The page's text couldn't be read");
    }

    await meanwhile();
    return taskResult({ missingWriting: false, text: "Page one" });
  });
}

async function readUpload(sourceId: string) {
  const runId = await startUploadReading(sourceId);
  await getRun(runId).returnValue;
}

describe("reading an upload", () => {
  it("reads past a slow first page and saves every page once in document order", async () => {
    const pages = Array.from({ length: 12 }, (_, index) => index);
    const upload = await owedUpload(pages);
    const lastStarted = Promise.withResolvers<null>();
    const transcribe = vi.mocked(transcribeMaterial).mockClear();

    transcribe.mockImplementation(async ({ image }) => {
      if (image.data === "0") {
        await lastStarted.promise;
      }

      if (image.data === "11") {
        lastStarted.resolve(null);
      }

      return taskResult({ missingWriting: false, text: String(image.data) });
    });

    await readUpload(upload.id);

    await expect(
      db.query.sources.findFirst({ where: { id: upload.id } }).then(foundRow),
    ).resolves.toMatchObject({ extractedText: pages.join("\f"), readState: "read" });

    expect(transcribe).toHaveBeenCalledTimes(pages.length);
  });

  it("reports a page it couldn't read once its failed reading is saved, without the page's error", async () => {
    const sent = recordFailureReports();
    const upload = await owedUpload();
    failSecondPage();

    await readUpload(upload.id);

    await expect(
      db.query.sources.findFirst({ where: { id: upload.id } }).then(foundRow),
    ).resolves.toMatchObject({ extractedText: "Page one\f", readState: "failed" });

    expect(sent).toStrictEqual([
      {
        error: undefined,
        key: "readUploadWorkflow",
        operation: "Reading an upload failed",
        tags: { "upload.failure": "pageUnreadable", "workflow.run_id": expect.any(String) },
      },
    ]);
  });

  it("keeps what could be read of a photo with an unreadable corner", async () => {
    const upload = await owedUpload([0]);

    vi.mocked(transcribeMaterial).mockResolvedValue(
      taskResult({ missingWriting: true, text: "Page one" }),
    );

    await readUpload(upload.id);

    await expect(
      db.query.sources.findFirst({ where: { id: upload.id } }).then(foundRow),
    ).resolves.toMatchObject({ extractedText: "Page one", readState: "read" });
  });

  it("stays quiet when the learner uploaded it again while it was read", async () => {
    const sent = recordFailureReports();
    const upload = await owedUpload();

    failSecondPage(() =>
      db
        .update(tables.sources)
        .set({ updatedAt: new Date() })
        .where(eq(tables.sources.id, upload.id))
        .returning()
        .then(foundRow),
    );

    await readUpload(upload.id);

    await expect(
      db.query.sources.findFirst({ where: { id: upload.id } }).then(foundRow),
    ).resolves.toMatchObject({ readState: "owed" });

    expect(sent).toStrictEqual([]);
  });
});
