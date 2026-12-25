import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { toDocumentParts } from "@zoonk/ai/tasks/research/research-documents";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { Response as PageResponse, fetch } from "undici";
import { assert, describe, expect, it, vi } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import { mockSession } from "../../_test-utils/mock-session";
import { loadSourceDocuments } from "./load-source-documents";
import { refreshOlderExamPdfs } from "./refresh-older-exam-pdfs";
import { registerSourceUpload } from "./register-upload";
import { shareSourceUpload } from "./share-upload";
import { PDF_CONTENT_TYPE } from "./source-limits";
import { getOwedSourceChange } from "./unnoticed-changes";
import { readUploadedBlob } from "./upload-blob";
import { refreshWebSource, storeWebSource } from "./web-sources";

function serve(bytes: Uint8Array, contentType = PDF_CONTENT_TYPE) {
  vi.mocked(fetch).mockImplementation(
    async () => new PageResponse(bytes, { headers: { "content-type": contentType } }),
  );
}

function notice() {
  return {
    kind: "official",
    language: "en",
    publisher: null,
    title: "Notice",
    topic: "regulation",
    url: `https://example.gov/file/pdf?id=${randomUUID()}`,
  } as const;
}

async function pdf() {
  return readFile(new URL("_test-fixtures/typed-with-scan.pdf", import.meta.url));
}

function amend(bytes: Buffer) {
  const next = Buffer.from(bytes);
  next.set([255, 0, 0, 255], bytes.indexOf(Buffer.from([0, 255, 255, 0])));
  return next;
}

describe("public PDF readings", () => {
  it("keeps the scanned annex in the file a text-preferring research step gets", async () => {
    keepPrivateBlobsInMemory();
    const bytes = await pdf();
    serve(bytes);
    const source = await storeWebSource(notice());
    const documents = await loadSourceDocuments([source.id], { preferText: true });

    expect(toDocumentParts(documents)).toContainEqual({
      data: new Uint8Array(bytes),
      mediaType: PDF_CONTENT_TYPE,
      type: "file",
    });

    expect(source.structure).toMatchObject({ mixedPdf: true, visualPages: [1] });
  });

  it("notices changed pixels in an equally long scan once, including when all the pages are scans", async () => {
    keepPrivateBlobsInMemory();
    const mixed = await pdf();

    const bytes = Buffer.from(
      mixed
        .toString("latin1")
        .replaceAll(/BT .*? ET/gu, (match) =>
          "q 32 0 0 32 15 15 cm /Im1 Do Q".padEnd(match.length),
        ),
      "latin1",
    );

    serve(bytes);
    const original = await storeWebSource(notice());
    serve(amend(bytes));
    const next = await refreshWebSource(original.id);

    expect(next?.status).toBe("changed");
    expect(next?.source.contentHash).not.toBe(original.contentHash);

    expect(next && getOwedSourceChange(next.source)).toMatchObject({
      previousHash: original.contentHash,
      revision: 1,
    });

    await expect(refreshWebSource(original.id)).resolves.toMatchObject({
      source: { unnoticedRevision: 1 },
      status: "unchanged",
    });
  });

  it("keeps page 41 in the research file when transcription stops at 40 pages", async () => {
    keepPrivateBlobsInMemory();
    const bytes = await readFile(new URL("_test-fixtures/long-scan.pdf", import.meta.url));
    serve(bytes);

    const source = await storeWebSource({
      ...notice(),
      readScan: async ({ indices }) => indices.map((index) => ({ index, text: "Scanned page" })),
      topic: "exam",
    });

    const documents = await loadSourceDocuments([source.id], { preferText: true });

    expect(source.structure).toMatchObject({ pages: 41, visualPages: expect.any(Array) });
    expect(documents[0]?.text?.match(/Scanned page/gu)).toHaveLength(40);
    expect(documents[0]?.file?.data).toStrictEqual(new Uint8Array(bytes));
  });

  it("recovers a missing page on the next check without announcing a new edition", async () => {
    keepPrivateBlobsInMemory();
    serve(await pdf());
    const source = await storeWebSource({ ...notice(), readScan: async () => [] });

    expect(source.readState).toBe("failed");

    const refreshed = await refreshWebSource(source.id, async () => [{ index: 1, text: "Annex" }]);

    expect(refreshed).toMatchObject({
      source: { readState: "read", unnoticedChanges: null },
      status: "unchanged",
    });

    const [document] = await loadSourceDocuments([source.id]);

    expect(document?.text).toBe("Biology notes\fAnnex\fCell division");
  });

  it("keeps the old row and owes no notice when only the mixed PDF reader changed", async () => {
    keepPrivateBlobsInMemory();
    const bytes = await pdf();
    const input = notice();
    serve(bytes);
    const source = await storeWebSource(input);
    const contentHash = createHash("sha256").update("Biology notes\f\fCell division").digest("hex");

    await db
      .update(tables.sources)
      .set({ contentHash, readVersion: 2, structure: { images: 0, pages: 3, topic: input.topic } })
      .where(eq(tables.sources.id, source.id));

    const upgraded = await storeWebSource(input);

    expect(upgraded).toMatchObject({
      id: source.id,
      identityKey: source.identityKey,
      structure: { visualPages: [1] },
      unnoticedChanges: null,
    });

    serve(amend(bytes));
    const changed = await storeWebSource(input);

    expect(getOwedSourceChange(changed)?.previousHash).toBe(upgraded.contentHash);
  });

  it("compares the saved file when a publisher replaces an annex before the first upgrade", async () => {
    const bytes = await pdf();
    const extractedText = "Biology notes\f\fCell division";
    const contentHash = createHash("sha256").update(extractedText).digest("hex");

    const source = await sourceFixture({
      contentHash,
      extractedText,
      mimeType: PDF_CONTENT_TYPE,
      readVersion: 2,
      structure: { images: 0, pages: 3, topic: "regulation" },
      url: notice().url,
      visibility: "public",
    });

    keepPrivateBlobsInMemory({
      [`public-sources/${source.id}/${contentHash}`]: { bytes, contentType: PDF_CONTENT_TYPE },
    });

    serve(amend(bytes));
    const changed = await refreshWebSource(source.id);

    expect(changed && getOwedSourceChange(changed.source)?.previousHash).toBe(contentHash);
  });

  it("reads an older annex again for a staff reread, from the kept file or a download whose typed pages match", async () => {
    const bytes = await pdf();
    const extractedText = "Biology notes\f\fCell division";
    const contentHash = createHash("sha256").update(extractedText).digest("hex");

    const older = () =>
      sourceFixture({
        contentHash,
        extractedText,
        mimeType: PDF_CONTENT_TYPE,
        readVersion: 2,
        structure: { images: 0, pages: 3, topic: "exam" },
        url: notice().url,
        visibility: "public",
      });

    const [kept, downloaded] = await Promise.all([older(), older()]);

    const exam = await examBlueprintFixture({
      edition: { annexHashes: { [downloaded.id]: contentHash, [kept.id]: contentHash } },
    });

    keepPrivateBlobsInMemory({
      [`public-sources/${kept.id}/${contentHash}`]: { bytes, contentType: PDF_CONTENT_TYPE },
    });

    serve(amend(bytes));
    const readScan = vi.fn(async () => [{ index: 1, text: "Annex" }]);
    await refreshOlderExamPdfs([kept.id, downloaded.id], readScan);
    const documents = await loadSourceDocuments([kept.id, downloaded.id]);

    expect(documents.map((document) => document.text)).toStrictEqual([
      "Biology notes\fAnnex\fCell division",
      "Biology notes\fAnnex\fCell division",
    ]);

    expect(documents[0]?.file?.data).toStrictEqual(new Uint8Array(bytes));

    const { edition } = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: exam.id } }),
    );

    expect(documents[0]?.contentHash).not.toBe(contentHash);

    expect(edition).toStrictEqual({
      annexHashes: { [downloaded.id]: contentHash, [kept.id]: documents[0]?.contentHash },
    });
  });

  it("keeps an older all-scan file's text when only its page breaks match a download", async () => {
    const mixed = await pdf();

    const scan = Buffer.from(
      mixed
        .toString("latin1")
        .replaceAll(/BT .*? ET/gu, (match) =>
          "q 32 0 0 32 15 15 cm /Im1 Do Q".padEnd(match.length),
        ),
      "latin1",
    );

    const extractedText = "Biology notes";

    const source = await sourceFixture({
      contentHash: createHash("sha256").update("\f\f").digest("hex"),
      extractedText,
      mimeType: PDF_CONTENT_TYPE,
      readVersion: 2,
      structure: { images: 0, pages: 3, topic: "exam" },
      url: notice().url,
      visibility: "public",
    });

    keepPrivateBlobsInMemory();
    serve(amend(scan));
    const readScan = vi.fn(async () => [{ index: 0, text: "Annex" }]);
    await refreshOlderExamPdfs([source.id], readScan);

    expect(readScan).not.toHaveBeenCalled();

    const kept = foundRow(await db.query.sources.findFirst({ where: { id: source.id } }));

    expect(kept).toMatchObject({ extractedText, readVersion: 2 });
  });

  it("reads an older all-scan file that was never read, since it has no text to keep", async () => {
    const mixed = await pdf();

    const scan = Buffer.from(
      mixed
        .toString("latin1")
        .replaceAll(/BT .*? ET/gu, (match) =>
          "q 32 0 0 32 15 15 cm /Im1 Do Q".padEnd(match.length),
        ),
      "latin1",
    );

    const source = await sourceFixture({
      contentHash: createHash("sha256").update("\f\f").digest("hex"),
      extractedText: null,
      mimeType: PDF_CONTENT_TYPE,
      readVersion: 1,
      structure: { images: 0, pages: 3, topic: "exam" },
      url: notice().url,
      visibility: "public",
    });

    keepPrivateBlobsInMemory();
    serve(amend(scan));
    const readScan = vi.fn(async () => [{ index: 0, text: "Annex" }]);
    await refreshOlderExamPdfs([source.id], readScan);
    const [document] = await loadSourceDocuments([source.id]);

    expect(document?.text?.split("\f")[0]).toBe("Annex");
  });

  it("keeps the exact scan behind a learner's octet-stream link for the private reading", async () => {
    keepPrivateBlobsInMemory();
    const user = await userFixture();
    mockSession(user.id);
    const bytes = await pdf();
    serve(bytes, "application/octet-stream");
    const result = await registerSourceUpload({ kind: "link", language: "en", url: notice().url });
    assert(result.status === "ready" && result.source.blobUrl);
    serve(amend(bytes));

    expect(result.source).toMatchObject({
      mimeType: PDF_CONTENT_TYPE,
      readState: "owed",
      visibility: "private",
    });

    const linked = await readUploadedBlob(result.source.blobUrl);

    expect(linked?.bytes).toStrictEqual(new Uint8Array(bytes));

    await expect(
      db.query.followUps.findMany({ where: { userId: user.id } }),
    ).resolves.toMatchObject([{ input: { sourceId: result.source.id }, kind: "readUpload" }]);
  });

  it("never shares a legacy upload on the strength of matching typed pages alone", async () => {
    const user = await userFixture();
    const extractedText = "Biology notes\f\fCell division";

    const upload = await sourceFixture({
      contentHash: createHash("sha256").update(extractedText).digest("hex"),
      extractedText,
      kind: "upload",
      mimeType: PDF_CONTENT_TYPE,
      ownerId: user.id,
      visibility: "private",
    });

    serve(amend(await pdf()));

    await expect(shareSourceUpload({ ...notice(), sourceId: upload.id })).resolves.toBeNull();
  });
});
