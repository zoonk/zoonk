import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { del, get, issueSignedToken, setTtl } from "@vercel/blob";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { Response as PageResponse, fetch } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { createSourceUploadToken } from "./create-upload-token";
import { answerGoalUploadRequest, recordGoalResearchOutcome } from "./goal-upload-request";
import { loadSourceDocuments } from "./load-source-documents";
import { hashDocument } from "./parse-document";
import { saveUploadReading } from "./read-upload-pages";
import { registerSourceUpload } from "./register-upload";
import { shareSourceUpload } from "./share-upload";
import { refreshWebSource } from "./web-sources";

const PRIVATE_STORE = { storeId: "store_test" };

const NOTICE_TEXT = "ENEM 2026: 180 questoes objetivas e uma redacao.";

function mockUploadedFile({
  bytes,
  contentType,
  pathname,
}: {
  bytes: Uint8Array;
  contentType: string;
  pathname: string;
}) {
  const url = `https://store.private.blob.vercel-storage.com/${pathname}`;

  vi.mocked(get).mockImplementation(async () => ({
    blob: {
      cacheControl: "",
      contentDisposition: "",
      contentType,
      downloadUrl: url,
      etag: "etag",
      pathname,
      size: bytes.byteLength,
      uploadedAt: new Date(),
      url,
    },
    headers: new Headers(),
    statusCode: 200,
    stream: new Response(new Uint8Array(bytes)).body!,
  }));

  return url;
}

function serveLinkedPage() {
  vi.mocked(fetch).mockResolvedValue(
    new PageResponse(`<p>${uniqueText()}</p>`, { headers: { "content-type": "text/html" } }),
  );
}

function uniqueText() {
  return `${NOTICE_TEXT} ${randomUUID()}`;
}

function servePublisherCopy(text: string) {
  vi.mocked(fetch).mockImplementation(
    async () => new PageResponse(text, { headers: { "content-type": "text/plain" } }),
  );
}

function shareNotice(sourceId: string) {
  return shareSourceUpload({
    language: "pt",
    publisher: null,
    sourceId,
    title: "Edital",
    url: "https://www.example.com/edital.txt",
  });
}

function uploadNotice({ text, userId }: { text: string; userId: string }) {
  const pathname = `sources/${userId}/${randomUUID()}-edital.md`;
  const bytes = new TextEncoder().encode(text);

  return { pathname, url: mockUploadedFile({ bytes, contentType: "text/markdown", pathname }) };
}

describe(registerSourceUpload, () => {
  beforeEach(() => {
    mockSession(null);
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", PRIVATE_STORE.storeId);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("requires a signed-in learner", async () => {
    await expect(
      registerSourceUpload({ kind: "text", language: "pt", text: "Notas de aula" }),
    ).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it("refuses a file outside the learner's own folder", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    mockSession(user.id);

    await expect(
      registerSourceUpload({
        kind: "file",
        language: "pt",
        pathname: `sources/${other.id}/notas.pdf`,
      }),
    ).resolves.toStrictEqual({ status: "invalidPathname" });

    expect(get).not.toHaveBeenCalled();
  });

  it("stores a new file as a private source of its owner, titled by its name, keeps the file and asks for a visibility check", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const text = uniqueText();
    const { pathname, url } = uploadNotice({ text, userId: user.id });

    const result = await registerSourceUpload({ kind: "file", language: "pt", pathname });

    expect(result).toMatchObject({ checkVisibility: true, status: "ready" });

    const source = await prisma.source.findFirstOrThrow({
      include: { learnerSources: true },
      where: { ownerId: user.id },
    });

    expect(source).toMatchObject({
      blobUrl: url,
      extractedText: text,
      kind: "upload",
      mimeType: "text/markdown",
      visibility: "private",
    });

    expect(source.title).toBe("edital");
    expect(source.identityKey).toBe(`private:${user.id}:upload:${source.contentHash}`);
    expect(source.learnerSources).toMatchObject([{ origin: "upload", userId: user.id }]);
    expect(setTtl).toHaveBeenCalledExactlyOnceWith(url, { ttlDays: null, ...PRIVATE_STORE });
    expect(del).not.toHaveBeenCalled();
  });

  it("titles a file by its name on the learner's device, which its path leaves out", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const fileName = "한국사 프린트.md";
    const pathname = getSourceUploadPathname({ fileName, userId: user.id });
    const bytes = new TextEncoder().encode(uniqueText());
    mockUploadedFile({ bytes, contentType: "text/markdown", pathname });

    await expect(
      registerSourceUpload({ fileName, kind: "file", language: "ko", pathname }),
    ).resolves.toMatchObject({ source: { title: "한국사 프린트" }, status: "ready" });
  });

  it("checks visibility without reading an otherwise typed PDF's blank page", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const bytes = await readFile(new URL("_test-fixtures/typed-with-blank.pdf", import.meta.url));
    const pathname = `sources/${user.id}/${randomUUID()}-typed.pdf`;
    mockUploadedFile({ bytes, contentType: "application/pdf", pathname });

    await expect(
      registerSourceUpload({ kind: "file", language: "en", pathname }),
    ).resolves.toMatchObject({
      checkVisibility: true,
      source: {
        contentHash: hashDocument({ bytes, text: "Biology notes\f\fCell division" }),
        readStatus: "readable",
      },
      status: "ready",
    });

    await expect(prisma.followUp.findMany({ where: { userId: user.id } })).resolves.toMatchObject([
      { kind: "checkUploadVisibility" },
    ]);
  });

  it("keeps a mixed PDF private with its scanned transcript even when its text layer matches a publisher copy", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const bytes = await readFile(new URL("_test-fixtures/typed-with-scan.pdf", import.meta.url));
    const pathname = `sources/${user.id}/${randomUUID()}-mixed.pdf`;
    mockUploadedFile({ bytes, contentType: "application/pdf", pathname });

    const result = await registerSourceUpload({ kind: "file", language: "en", pathname });

    expect
      .soft(result)
      .toMatchObject({
        checkVisibility: false,
        source: { contentHash: hashDocument({ bytes, text: null }), readStatus: "reading" },
        status: "ready",
      });

    if (result.status !== "ready") {
      throw new Error("The mixed PDF should be accepted");
    }

    const sourceId = result.source.id;

    await expect(prisma.followUp.findMany({ where: { userId: user.id } })).resolves.toMatchObject([
      { input: { sourceId }, kind: "readUpload" },
    ]);

    await saveUploadReading({
      failed: false,
      pages: [{ index: 1, text: "Scanned drawing" }],
      sourceId,
    });

    await expect
      .soft(prisma.followUp.findMany({ where: { kind: "checkUploadVisibility", userId: user.id } }))
      .resolves.toStrictEqual([]);

    const publisherText = "Biology notes\f\fCell division";
    servePublisherCopy(publisherText);

    await expect.soft(shareNotice(sourceId)).resolves.toBeNull();

    const transcript = "Biology notes\fScanned drawing\fCell division";

    await expect(
      prisma.source.findUniqueOrThrow({ where: { id: sourceId } }),
    ).resolves.toMatchObject({
      extractedText: transcript,
      readState: "read",
      visibility: "private",
    });

    await expect(loadSourceDocuments([sourceId], { preferText: true })).resolves.toMatchObject([
      { file: { data: new Uint8Array(bytes), mediaType: "application/pdf" }, text: transcript },
    ]);
  });

  it("adopts the learner's pre-reading photo when they upload it again", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const bytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4//8/AAX+Av5Y8msOAAAAAElFTkSuQmCC",
      "base64",
    );

    const pathname = `sources/${user.id}/${randomUUID()}-notes.png`;
    const contentHash = hashDocument({ bytes, text: null });

    const source = await sourceFixture({
      blobUrl: mockUploadedFile({ bytes, contentType: "image/png", pathname }),
      contentHash,
      identityKey: `private:${user.id}:upload:${contentHash}`,
      kind: "upload",
      mimeType: "image/png",
      ownerId: user.id,
      url: null,
      visibility: "private",
    });

    await expect(
      registerSourceUpload({ kind: "file", language: "en", pathname }),
    ).resolves.toMatchObject({
      checkVisibility: false,
      source: { id: source.id, readStatus: "reading" },
      status: "ready",
    });

    await expect(
      prisma.source.findUniqueOrThrow({ where: { id: source.id } }),
    ).resolves.toMatchObject({ readState: "owed", structure: { visualPages: [0] } });

    await expect(prisma.followUp.findMany({ where: { userId: user.id } })).resolves.toMatchObject([
      { input: { sourceId: source.id }, kind: "readUpload" },
    ]);
  });

  it("keeps the adopted file when the same new photo of a pre-reading copy is registered twice at once", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const bytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4//8/AAX+Av5Y8msOAAAAAElFTkSuQmCC",
      "base64",
    );

    const contentHash = hashDocument({ bytes, text: null });

    const source = await sourceFixture({
      blobUrl: `https://store.private.blob.vercel-storage.com/sources/${user.id}/old-notes.png`,
      contentHash,
      identityKey: `private:${user.id}:upload:${contentHash}`,
      kind: "upload",
      mimeType: "image/png",
      ownerId: user.id,
      url: null,
      visibility: "private",
    });

    const pathname = `sources/${user.id}/${randomUUID()}-notes.png`;
    const newUrl = mockUploadedFile({ bytes, contentType: "image/png", pathname });
    const bothReading = Promise.withResolvers<null>();
    const readBlob = vi.mocked(get).getMockImplementation();

    vi.mocked(get).mockImplementation(async (...args) => {
      if (vi.mocked(get).mock.calls.length === 2) {
        bothReading.resolve(null);
      }

      await bothReading.promise;
      return readBlob?.(...args) ?? null;
    });

    await Promise.all([
      registerSourceUpload({ kind: "file", language: "en", pathname }),
      registerSourceUpload({ kind: "file", language: "en", pathname }),
    ]);

    await expect(
      prisma.source.findUniqueOrThrow({ where: { id: source.id } }),
    ).resolves.toMatchObject({ blobUrl: newUrl, readState: "owed" });

    expect(del).not.toHaveBeenCalledWith(newUrl, expect.anything());
  });

  it("creates a private reading source when the learner's legacy mixed PDF has a text hash", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const bytes = await readFile(new URL("_test-fixtures/typed-with-scan.pdf", import.meta.url));
    const text = "Biology notes\f\fCell division";
    const contentHash = hashDocument({ bytes, text });

    const source = await sourceFixture({
      blobUrl: `https://store.private.blob.vercel-storage.com/sources/${user.id}/old-mixed.pdf`,
      contentHash,
      createdAt: new Date("2026-01-05T12:00:00Z"),
      extractedText: text,
      identityKey: `private:${user.id}:upload:${contentHash}`,
      kind: "upload",
      mimeType: "application/pdf",
      ownerId: user.id,
      readState: null,
      structure: { images: 0, pages: 3, topic: null },
      url: null,
      visibility: "private",
    });

    const pathname = `sources/${user.id}/${randomUUID()}-mixed.pdf`;
    const url = mockUploadedFile({ bytes, contentType: "application/pdf", pathname });

    const result = await registerSourceUpload({ kind: "file", language: "en", pathname });

    expect(result).toMatchObject({
      checkVisibility: false,
      source: {
        blobUrl: url,
        contentHash: hashDocument({ bytes, text: null }),
        readState: "owed",
        readStatus: "reading",
        structure: { mixedPdf: true, visualPages: [1] },
        visibility: "private",
      },
      status: "ready",
    });

    if (result.status !== "ready") {
      throw new Error("The mixed PDF should be accepted");
    }

    expect(result.source.id).not.toBe(source.id);

    await expect(prisma.followUp.findMany({ where: { userId: user.id } })).resolves.toMatchObject([
      { input: { sourceId: result.source.id }, kind: "readUpload" },
    ]);

    await expect(
      prisma.source.findUniqueOrThrow({ where: { id: source.id } }),
    ).resolves.toMatchObject({ blobUrl: source.blobUrl, contentHash, readState: null });

    expect(del).not.toHaveBeenCalled();
  });

  it("keeps two different scans with the same text layer as separate private sources", async () => {
    const user = await userFixture();
    mockSession(user.id);

    async function registerScan(name: string) {
      const bytes = await readFile(new URL(`_test-fixtures/${name}`, import.meta.url));
      const pathname = `sources/${user.id}/${randomUUID()}-${name}`;
      mockUploadedFile({ bytes, contentType: "application/pdf", pathname });

      await expect(
        registerSourceUpload({ kind: "file", language: "en", pathname }),
      ).resolves.toMatchObject({
        checkVisibility: false,
        source: { readStatus: "reading" },
        status: "ready",
      });
    }

    await registerScan("tiled-scan.pdf");
    await registerScan("other-scan.pdf");

    const sources = await prisma.source.findMany({ where: { ownerId: user.id } });

    expect(sources.map((source) => source.extractedText)).toStrictEqual(["\f", "\f"]);
    expect(new Set(sources.map((source) => source.contentHash)).size).toBe(2);
  });

  it("owes one read when the same scan arrives at once in two languages", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const bytes = await readFile(new URL("_test-fixtures/tiled-scan.pdf", import.meta.url));
    const firstPath = `sources/${user.id}/${randomUUID()}-notes.pdf`;
    const secondPath = `sources/${user.id}/${randomUUID()}-notes.pdf`;
    mockUploadedFile({ bytes, contentType: "application/pdf", pathname: firstPath });

    const uploads = await Promise.all([
      registerSourceUpload({ kind: "file", language: "en", pathname: firstPath }),
      registerSourceUpload({ kind: "file", language: "pt", pathname: secondPath }),
    ]);

    expect(uploads).toMatchObject([
      { source: { readStatus: "reading" }, status: "ready" },
      { source: { readStatus: "reading" }, status: "ready" },
    ]);

    await expect(prisma.source.count({ where: { ownerId: user.id } })).resolves.toBe(1);

    await expect(
      prisma.followUp.count({ where: { kind: "readUpload", userId: user.id } }),
    ).resolves.toBe(1);
  });

  it.each(["failed", "read"] as const)(
    "re-adding an empty scan after a %s read",
    async (readState) => {
      const user = await userFixture();
      mockSession(user.id);
      const bytes = await readFile(new URL("_test-fixtures/tiled-scan.pdf", import.meta.url));
      const initialPath = `sources/${user.id}/${randomUUID()}-notes.pdf`;
      mockUploadedFile({ bytes, contentType: "application/pdf", pathname: initialPath });

      const first = await registerSourceUpload({
        kind: "file",
        language: "en",
        pathname: initialPath,
      });

      if (first.status !== "ready") {
        throw new Error("The scan should be accepted");
      }

      const sourceId = first.source.id;
      await prisma.source.update({ data: { readState }, where: { id: sourceId } });
      await prisma.followUp.deleteMany({ where: { userId: user.id } });
      const nextPath = `sources/${user.id}/${randomUUID()}-notes.pdf`;
      mockUploadedFile({ bytes, contentType: "application/pdf", pathname: nextPath });

      await expect(
        registerSourceUpload({ kind: "file", language: "en", pathname: nextPath }),
      ).resolves.toMatchObject({
        checkVisibility: false,
        source: { id: sourceId, readStatus: readState === "failed" ? "reading" : "unreadable" },
        status: "ready",
      });

      await expect(prisma.followUp.findMany({ where: { userId: user.id } })).resolves.toMatchObject(
        readState === "failed" ? [{ input: { sourceId }, kind: "readUpload" }] : [],
      );
    },
  );

  it("stores no source while its file would still expire, so trying again stores it", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const { pathname, url } = uploadNotice({ text: uniqueText(), userId: user.id });
    vi.mocked(setTtl).mockRejectedValueOnce(new Error("Blob storage is unavailable"));

    await expect(registerSourceUpload({ kind: "file", language: "pt", pathname })).rejects.toThrow(
      "Blob storage is unavailable",
    );

    await expect(prisma.source.count({ where: { ownerId: user.id } })).resolves.toBe(0);

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname }),
    ).resolves.toMatchObject({ checkVisibility: true, status: "ready" });

    await expect(
      prisma.source.findFirstOrThrow({ where: { ownerId: user.id } }),
    ).resolves.toMatchObject({ blobUrl: url });
  });

  it("reads a pasted link as the learner's own source, titled by its address", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const text = uniqueText();

    vi.mocked(fetch).mockResolvedValue(
      new PageResponse(`<p>${text}</p>`, { headers: { "content-type": "text/html" } }),
    );

    const result = await registerSourceUpload({
      kind: "link",
      language: "pt",
      url: "https://www.example.com/aulas/glic%C3%B3lise#topo",
    });

    expect(result).toMatchObject({ checkVisibility: true, status: "ready" });

    const source = await prisma.source.findFirstOrThrow({ where: { ownerId: user.id } });

    expect(source).toMatchObject({
      blobUrl: null,
      kind: "upload",
      mimeType: "text/html",
      title: "example.com/aulas/glicólise",
      url: "https://www.example.com/aulas/glic%C3%B3lise",
      visibility: "private",
    });

    expect(source.extractedText).toContain(text);
  });

  it("refuses links that aren't public web pages", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await expect(
      registerSourceUpload({ kind: "link", language: "pt", url: "http://localhost:3000/notes" }),
    ).resolves.toStrictEqual({ status: "unsupported" });
  });

  it("links a document already shared publicly instead of storing it again", async () => {
    const [user, uploader] = await Promise.all([userFixture(), userFixture()]);

    const text = uniqueText();

    mockSession(uploader.id);
    const first = uploadNotice({ text, userId: uploader.id });

    const created = await registerSourceUpload({
      kind: "file",
      language: "pt",
      pathname: first.pathname,
    });

    if (created.status !== "ready") {
      throw new Error("The first upload should be stored.");
    }

    await prisma.source.update({
      data: { ownerId: null, visibility: "public" },
      where: { id: created.source.id },
    });

    mockSession(user.id);
    const second = uploadNotice({ text, userId: user.id });

    const result = await registerSourceUpload({
      kind: "file",
      language: "en",
      pathname: second.pathname,
    });

    expect(result).toMatchObject({
      checkVisibility: false,
      source: { id: created.source.id },
      status: "ready",
    });

    expect(del).toHaveBeenCalledWith(second.url, PRIVATE_STORE);

    await expect(
      prisma.learnerSource.findMany({ where: { sourceId: created.source.id } }),
    ).resolves.toHaveLength(2);
  });

  it("never gives one learner another learner's private upload", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);
    const text = uniqueText();

    mockSession(owner.id);
    const ownerResult = await registerSourceUpload({ kind: "text", language: "pt", text });

    mockSession(other.id);
    const otherResult = await registerSourceUpload({ kind: "text", language: "pt", text });

    expect(ownerResult).toMatchObject({ status: "ready" });
    expect(otherResult).toMatchObject({ checkVisibility: true, status: "ready" });

    if (ownerResult.status !== "ready" || otherResult.status !== "ready") {
      throw new Error("Both uploads should be stored.");
    }

    expect(otherResult.source.id).not.toBe(ownerResult.source.id);
    expect(otherResult.source.ownerId).toBe(other.id);
  });

  it("returns the learner's earlier copy when they upload the same text again", async () => {
    const user = await userFixture();
    const text = uniqueText();
    mockSession(user.id);

    const first = await registerSourceUpload({ kind: "text", language: "pt", text });

    const second = await registerSourceUpload({
      kind: "text",
      language: "pt",
      text: `  ${text}\n`,
    });

    expect(second).toMatchObject({ checkVisibility: false, status: "ready" });

    if (first.status !== "ready" || second.status !== "ready") {
      throw new Error("Both registrations should succeed.");
    }

    expect(second.source.id).toBe(first.source.id);
    await expect(prisma.learnerSource.count({ where: { userId: user.id } })).resolves.toBe(1);
  });

  it("asks for one visibility check when the same file is registered twice at once", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const { pathname } = uploadNotice({ text: uniqueText(), userId: user.id });
    const bothReading = Promise.withResolvers<null>();
    const readBlob = vi.mocked(get).getMockImplementation();

    vi.mocked(get).mockImplementation(async (...args) => {
      if (vi.mocked(get).mock.calls.length === 2) {
        bothReading.resolve(null);
      }

      await bothReading.promise;
      return readBlob?.(...args) ?? null;
    });

    const results = await Promise.all([
      registerSourceUpload({ kind: "file", language: "pt", pathname }),
      registerSourceUpload({ kind: "file", language: "pt", pathname }),
    ]);

    expect(
      results.filter((result) => result.status === "ready" && result.checkVisibility),
    ).toHaveLength(1);

    const source = await prisma.source.findFirstOrThrow({ where: { ownerId: user.id } });

    await expect(
      prisma.followUp.findMany({ select: { input: true, kind: true }, where: { userId: user.id } }),
    ).resolves.toStrictEqual([{ input: { sourceId: source.id }, kind: "checkUploadVisibility" }]);
  });

  it("keeps the file when the same registration is retried", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const { pathname } = uploadNotice({ text: uniqueText(), userId: user.id });

    const first = await registerSourceUpload({ kind: "file", language: "pt", pathname });
    const retry = await registerSourceUpload({ kind: "file", language: "pt", pathname });

    expect(retry).toMatchObject({ checkVisibility: false, status: "ready" });

    if (first.status !== "ready" || retry.status !== "ready") {
      throw new Error("Both registrations should succeed.");
    }

    expect(retry.source.id).toBe(first.source.id);
    expect(del).not.toHaveBeenCalled();
  });

  it("answers a retried file registration after sharing removed its file", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const { pathname } = uploadNotice({ text: uniqueText(), userId: user.id });

    const first = await registerSourceUpload({ kind: "file", language: "pt", pathname });

    if (first.status !== "ready") {
      throw new Error("The first registration should succeed.");
    }

    await prisma.source.update({
      data: { blobUrl: null, ownerId: null, visibility: "public" },
      where: { id: first.source.id },
    });

    vi.mocked(get).mockResolvedValue(null);

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname }),
    ).resolves.toMatchObject({
      checkVisibility: false,
      source: { id: first.source.id },
      status: "ready",
    });
  });

  it("answers a retried file registration after its file matched a stored copy", async () => {
    const user = await userFixture();
    const text = uniqueText();

    const shared = await sourceFixture({
      contentHash: hashDocument({ bytes: new TextEncoder().encode(text), text }),
    });

    mockSession(user.id);
    const { pathname } = uploadNotice({ text, userId: user.id });

    await registerSourceUpload({ kind: "file", language: "pt", pathname });
    vi.mocked(get).mockResolvedValue(null);

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname }),
    ).resolves.toMatchObject({
      checkVisibility: false,
      source: { id: shared.id },
      status: "ready",
    });
  });

  it("answers a retried file registration after sharing merged it into another copy", async () => {
    const user = await userFixture();
    const text = uniqueText();
    mockSession(user.id);
    const { pathname } = uploadNotice({ text, userId: user.id });

    const first = await registerSourceUpload({ kind: "file", language: "pt", pathname });

    if (first.status !== "ready") {
      throw new Error("The first registration should succeed.");
    }

    const shared = await sourceFixture({ contentHash: first.source.contentHash });

    vi.mocked(fetch).mockResolvedValue(
      new PageResponse(text, { headers: { "content-type": "text/markdown" } }),
    );

    await expect(
      shareSourceUpload({
        language: "pt",
        publisher: null,
        sourceId: first.source.id,
        title: "Edital",
        url: "https://www.example.com/edital.md",
      }),
    ).resolves.toStrictEqual({ merged: true, sourceId: shared.id });

    vi.mocked(get).mockResolvedValue(null);

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname }),
    ).resolves.toMatchObject({
      checkVisibility: false,
      source: { id: shared.id },
      status: "ready",
    });
  });

  it("records an upload of a document research had already linked as the learner's own", async () => {
    const user = await userFixture();
    const text = uniqueText();

    const [researched, uploadedFor, shared] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
      sourceFixture({ contentHash: hashDocument({ bytes: new TextEncoder().encode(text), text }) }),
    ]);

    await learnerSourceFixture({
      goalId: researched.id,
      origin: "research",
      sourceId: shared.id,
      userId: user.id,
    });

    mockSession(user.id);

    await expect(
      registerSourceUpload({ goalId: uploadedFor.id, kind: "text", language: "pt", text }),
    ).resolves.toMatchObject({ source: { id: shared.id }, status: "ready" });

    const [links, attached] = await Promise.all([
      prisma.learnerSource.findMany({ select: { origin: true }, where: { userId: user.id } }),
      prisma.goalSource.findMany({
        select: { goalId: true, origin: true },
        where: { sourceId: shared.id },
      }),
    ]);

    expect(links).toStrictEqual([{ origin: "upload" }]);

    expect(attached).toHaveLength(2);

    expect(attached).toStrictEqual(
      expect.arrayContaining([
        { goalId: researched.id, origin: "research" },
        { goalId: uploadedFor.id, origin: "upload" },
      ]),
    );
  });

  it("charges each download when the same link is sent twice at once, and stores it once", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const page = `<p>${uniqueText()}</p>`;
    const bothFetching = Promise.withResolvers<null>();

    vi.mocked(fetch).mockImplementation(async () => {
      if (vi.mocked(fetch).mock.calls.length === 2) {
        bothFetching.resolve(null);
      }

      await bothFetching.promise;
      return new PageResponse(page, { headers: { "content-type": "text/html" } });
    });

    const link = { kind: "link", language: "pt", url: "https://www.example.com/edital" } as const;
    await Promise.all([registerSourceUpload(link), registerSourceUpload(link)]);

    await expect(
      prisma.usageRecord.count({ where: { kind: "upload", userId: user.id } }),
    ).resolves.toBe(2);

    await expect(prisma.source.count({ where: { ownerId: user.id } })).resolves.toBe(1);
  });

  it("answers a link it already stored without downloading or charging it again", async () => {
    const user = await userFixture();
    mockSession(user.id);
    serveLinkedPage();
    const link = { kind: "link", language: "pt", url: "https://www.example.com/edital" } as const;

    const first = await registerSourceUpload(link);
    const again = await registerSourceUpload(link);

    expect(first).toMatchObject({ status: "ready" });

    expect(again).toMatchObject({
      checkVisibility: false,
      source: { id: first.status === "ready" ? first.source.id : "" },
      status: "ready",
    });

    expect(fetch).toHaveBeenCalledOnce();

    await expect(
      prisma.usageRecord.count({ where: { kind: "upload", userId: user.id } }),
    ).resolves.toBe(1);
  });

  it("charges nothing more for pasted text sent again after sharing merged it into another copy", async () => {
    const [first, second] = await Promise.all([userFixture(), userFixture()]);
    const text = uniqueText();
    servePublisherCopy(text);

    mockSession(first.id);
    const shared = await registerSourceUpload({ kind: "text", language: "pt", text });
    mockSession(second.id);
    const merged = await registerSourceUpload({ kind: "text", language: "pt", text });

    if (shared.status !== "ready" || merged.status !== "ready") {
      throw new Error("Both uploads should be stored.");
    }

    await shareNotice(shared.source.id);

    await expect(shareNotice(merged.source.id)).resolves.toStrictEqual({
      merged: true,
      sourceId: shared.source.id,
    });

    await expect(
      registerSourceUpload({ kind: "text", language: "pt", text }),
    ).resolves.toMatchObject({ source: { id: shared.source.id }, status: "ready" });

    await expect(
      prisma.usageRecord.count({ where: { kind: "upload", userId: second.id } }),
    ).resolves.toBe(1);
  });

  it("answers pasted text sent again with the shared copy it became, after that copy was updated", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ researchUploadReason: "noOfficialSource", userId: user.id });
    const text = uniqueText();
    servePublisherCopy(text);
    mockSession(user.id);

    const first = await registerSourceUpload({
      goalId: goal.id,
      kind: "text",
      language: "pt",
      text,
    });

    if (first.status !== "ready") {
      throw new Error("The first upload should be stored.");
    }

    await expect(
      answerGoalUploadRequest({ goalId: goal.id, sourceIds: [first.source.id] }),
    ).resolves.toMatchObject({ status: "ready" });

    await shareNotice(first.source.id);
    servePublisherCopy(uniqueText());

    await expect(refreshWebSource(first.source.id)).resolves.toMatchObject({ status: "changed" });

    await recordGoalResearchOutcome({ goalId: goal.id, uploadReason: "unverified" });

    const again = await registerSourceUpload({
      goalId: goal.id,
      kind: "text",
      language: "pt",
      text,
    });

    expect(again).toMatchObject({
      checkVisibility: false,
      source: { id: first.source.id },
      status: "ready",
    });

    await expect(
      answerGoalUploadRequest({ goalId: goal.id, sourceIds: [first.source.id] }),
    ).resolves.toStrictEqual({ status: "alreadyAnswered" });

    await expect(
      prisma.usageRecord.count({ where: { kind: "upload", userId: user.id } }),
    ).resolves.toBe(1);
  });

  it("links the upload to the learner's goal but not to someone else's", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);

    const [ownGoal, otherGoal] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: other.id }),
    ]);

    mockSession(user.id);

    await registerSourceUpload({
      goalId: ownGoal.id,
      kind: "text",
      language: "pt",
      text: uniqueText(),
    });

    await registerSourceUpload({
      goalId: otherGoal.id,
      kind: "text",
      language: "pt",
      text: uniqueText(),
    });

    const [links, attached] = await Promise.all([
      prisma.learnerSource.count({ where: { userId: user.id } }),
      prisma.goalSource.findMany({
        select: { goalId: true },
        where: { source: { learnerSources: { some: { userId: user.id } } } },
      }),
    ]);

    expect(links).toBe(2);
    expect(attached).toStrictEqual([{ goalId: ownGoal.id }]);
  });

  it("adds the same upload to another of the learner's goals, keeping it on the first", async () => {
    const user = await userFixture();

    const [first, second] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const text = uniqueText();
    mockSession(user.id);

    const upload = await registerSourceUpload({
      goalId: first.id,
      kind: "text",
      language: "pt",
      text,
    });

    await registerSourceUpload({ goalId: second.id, kind: "text", language: "pt", text });

    const sourceId = upload.status === "ready" ? upload.source.id : "";

    await expect(
      prisma.goalSource.findMany({
        orderBy: { goalId: "asc" },
        select: { goalId: true, origin: true },
        where: { sourceId },
      }),
    ).resolves.toStrictEqual(
      [first.id, second.id].toSorted().map((goalId) => ({ goalId, origin: "upload" })),
    );
  });

  it("stops at the plan's daily upload allowance and keeps no file", async () => {
    const user = await userFixture();
    await usageRecordsFixture({ count: 3, kind: "upload", userId: user.id });
    mockSession(user.id);

    const { pathname, url } = uploadNotice({ text: uniqueText(), userId: user.id });

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname }),
    ).resolves.toMatchObject({
      limit: { limit: 3, period: "day", resource: "upload" },
      status: "limitReached",
    });

    expect(del).toHaveBeenCalledWith(url, PRIVATE_STORE);
    await expect(prisma.source.count({ where: { ownerId: user.id } })).resolves.toBe(0);
  });

  it("doesn't download a link once the learner has no uploads left", async () => {
    const user = await userFixture();
    await usageRecordsFixture({ count: 3, kind: "upload", userId: user.id });
    mockSession(user.id);
    serveLinkedPage();

    await expect(
      registerSourceUpload({ kind: "link", language: "pt", url: "https://www.example.com/edital" }),
    ).resolves.toMatchObject({ limit: { resource: "upload" }, status: "limitReached" });

    expect(fetch).not.toHaveBeenCalled();
  });

  it("doesn't download a guest's link", async () => {
    const guest = await userFixture();
    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });
    mockGuestSession(guest.id);
    serveLinkedPage();

    await expect(
      registerSourceUpload({ kind: "link", language: "pt", url: "https://www.example.com/edital" }),
    ).resolves.toMatchObject({ status: "limitReached" });

    expect(fetch).not.toHaveBeenCalled();
  });

  it("doesn't download a link while a Plus learner's uploads are spaced out", async () => {
    const user = await userFixture();

    await Promise.all([
      prisma.subscription.create({
        data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
      }),
      usageRecordsFixture({ count: 30, kind: "upload", userId: user.id }),
    ]);

    mockSession(user.id);
    serveLinkedPage();

    await expect(
      registerSourceUpload({ kind: "link", language: "pt", url: "https://www.example.com/edital" }),
    ).resolves.toMatchObject({ status: "slowDown" });

    expect(fetch).not.toHaveBeenCalled();
  });

  it("downloads only one of two links sent at once for the last upload left", async () => {
    const user = await userFixture();
    await usageRecordsFixture({ count: 2, kind: "upload", userId: user.id });
    mockSession(user.id);
    serveLinkedPage();

    const results = await Promise.all(
      ["https://www.example.com/edital", "https://www.example.com/aviso"].map((url) =>
        registerSourceUpload({ kind: "link", language: "pt", url }),
      ),
    );

    expect(results.map((result) => result.status).toSorted()).toStrictEqual([
      "limitReached",
      "ready",
    ]);

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("counts each try of a link it couldn't read, since each download is claimed first", async () => {
    const user = await userFixture();
    await usageRecordsFixture({ count: 2, kind: "upload", userId: user.id });
    mockSession(user.id);
    vi.mocked(fetch).mockResolvedValue(new PageResponse("Not found", { status: 404 }));
    const link = { kind: "link", language: "pt", url: "https://www.example.com/edital" } as const;

    await expect(registerSourceUpload(link)).resolves.toStrictEqual({ status: "notFound" });

    await expect(registerSourceUpload(link)).resolves.toMatchObject({
      limit: { resource: "upload" },
      status: "limitReached",
    });

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("counts a file once: signing its upload, registering it and pasting the same text", async () => {
    const user = await userFixture();
    await usageRecordsFixture({ count: 2, kind: "upload", userId: user.id });
    mockSession(user.id);

    vi.mocked(issueSignedToken).mockResolvedValue({
      clientSigningToken: "client-signing-token",
      delegationToken: "delegation-token",
      validUntil: Date.now(),
    });

    const text = uniqueText();
    const { pathname } = uploadNotice({ text, userId: user.id });

    const countUploads = () =>
      prisma.usageRecord.count({ where: { kind: "upload", userId: user.id } });

    await expect(createSourceUploadToken({ pathname })).resolves.toMatchObject({ status: "ready" });
    await expect(countUploads()).resolves.toBe(3);

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      registerSourceUpload({ kind: "text", language: "pt", text }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(countUploads()).resolves.toBe(3);
  });

  it("doesn't let guests upload", async () => {
    const guest = await userFixture();
    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });
    mockGuestSession(guest.id);

    await expect(
      registerSourceUpload({ kind: "text", language: "pt", text: uniqueText() }),
    ).resolves.toMatchObject({ status: "limitReached" });
  });

  it("counts an upload once, so registering the same text again is free", async () => {
    const user = await userFixture();
    const text = uniqueText();
    await usageRecordsFixture({ count: 2, kind: "upload", userId: user.id });
    mockSession(user.id);

    await expect(
      registerSourceUpload({ kind: "text", language: "pt", text }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      registerSourceUpload({ kind: "text", language: "pt", text }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      prisma.usageRecord.count({ where: { kind: "upload", userId: user.id } }),
    ).resolves.toBe(3);
  });
});
