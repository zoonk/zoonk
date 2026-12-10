import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { prisma } from "@zoonk/db";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { describe, expect, it, vi } from "vitest";
import { FatalError } from "workflow";
import { getRun } from "workflow/api";
import { startUploadReading } from "./read-upload-workflow";

// Not package exports: mocked by file, as read-upload-pages imports them.
vi.mock("../../../../../packages/core/src/library/sources/upload-blob", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readUploadedBlob: vi.fn(async (url: string) => ({
    bytes: new Uint8Array([1]),
    contentType: "image/png",
    url,
  })),
}));

vi.mock("../../../../../packages/core/src/library/sources/render-photo-page", () => ({
  renderPhotoPage: vi.fn(async () => ({ data: new Uint8Array([1]), mediaType: "image/png" })),
}));

vi.mock("@zoonk/ai/tasks/material/transcribe-material", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  transcribeMaterial: vi.fn(),
}));

async function owedUpload() {
  const owner = await userFixture();

  return sourceFixture({
    blobUrl: `https://blob.test/${crypto.randomUUID()}.png`,
    extractedText: "\f",
    kind: "upload",
    mimeType: "image/png",
    ownerId: owner.id,
    readState: "owed",
    structure: { images: 2, pages: 2, topic: null, visualPages: [0, 1] },
    visibility: "private",
  });
}

/** The second page can't be read; `meanwhile` runs while the first is read. */
function failSecondPage(meanwhile: () => Promise<unknown> = async () => null) {
  let calls = 0;

  vi.mocked(transcribeMaterial).mockImplementation(async () => {
    calls += 1;

    if (calls > 1) {
      throw new FatalError("The page's text couldn't be read");
    }

    await meanwhile();
    return { data: { text: "Page one" } } as never;
  });
}

async function readUpload(sourceId: string) {
  const runId = await startUploadReading(sourceId);
  await getRun(runId).returnValue;
}

describe("reading an upload", () => {
  it("reports a page it couldn't read once its failed reading is saved, without the page's error", async () => {
    const sent = recordFailureReports();
    const upload = await owedUpload();
    failSecondPage();

    await readUpload(upload.id);

    await expect(
      prisma.source.findUniqueOrThrow({ where: { id: upload.id } }),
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

  it("stays quiet when the learner uploaded it again while it was read", async () => {
    const sent = recordFailureReports();
    const upload = await owedUpload();

    failSecondPage(() =>
      prisma.source.update({ data: { updatedAt: new Date() }, where: { id: upload.id } }),
    );

    await readUpload(upload.id);

    await expect(
      prisma.source.findUniqueOrThrow({ where: { id: upload.id } }),
    ).resolves.toMatchObject({ readState: "owed" });

    expect(sent).toStrictEqual([]);
  });
});
