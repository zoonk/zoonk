import { randomUUID } from "node:crypto";
import { get, setTtl } from "@vercel/blob";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import sharp from "sharp";
import { Response as PageResponse, fetch } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { registerSourceUpload } from "./register-upload";
import { MAX_SOURCE_UPLOAD_BYTES } from "./source-contract";

function mockStoredFile({
  bytes,
  contentType,
  pathname,
  size = bytes.byteLength,
}: {
  bytes: Uint8Array;
  contentType: string;
  pathname: string;
  size?: number;
}) {
  const url = `https://store.private.blob.vercel-storage.com/${pathname}`;

  vi.mocked(get).mockResolvedValue({
    blob: {
      cacheControl: "",
      contentDisposition: "",
      contentType,
      downloadUrl: url,
      etag: "etag",
      pathname,
      size,
      uploadedAt: new Date(),
      url,
    },
    headers: new Headers(),
    statusCode: 200,
    stream: new Response(new Uint8Array(bytes)).body!,
  });
}

function servePage(response: PageResponse) {
  vi.mocked(fetch).mockResolvedValue(response);
}

async function signedIn() {
  const user = await userFixture();
  mockSession(user.id);

  return { pathname: (name: string) => `sources/${user.id}/${name}`, user };
}

async function expectNoSource({ uploads = 0, userId }: { uploads?: number; userId: string }) {
  const [sources, usage] = await Promise.all([
    prisma.source.count({ where: { ownerId: userId } }),
    prisma.usageRecord.count({ where: { kind: "upload", userId } }),
  ]);

  expect({ sources, usage }).toStrictEqual({ sources: 0, usage: uploads });
}

describe("uploads that can't be read", () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuses pasted text that's only whitespace", async () => {
    const { user } = await signedIn();

    await expect(
      registerSourceUpload({ kind: "text", language: "pt", text: "  \n\t " }),
    ).resolves.toStrictEqual({ status: "unsupported" });

    await expectNoSource({ userId: user.id });
  });

  it("says a file is missing when storage has no such file, or it's over the size limit", async () => {
    const { pathname, user } = await signedIn();
    const file = pathname(`notes-${randomUUID()}.md`);

    vi.mocked(get).mockResolvedValue(null);

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname: file }),
    ).resolves.toStrictEqual({ status: "notFound" });

    mockStoredFile({
      bytes: new TextEncoder().encode("Notes"),
      contentType: "text/markdown",
      pathname: file,
      size: MAX_SOURCE_UPLOAD_BYTES + 1,
    });

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname: file }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expectNoSource({ userId: user.id });
  });

  it("refuses a file type it can't read and a damaged PDF, and leaves each file to expire", async () => {
    const { pathname, user } = await signedIn();
    const video = pathname(`lecture-${randomUUID()}.mp4`);
    const pdf = pathname(`notice-${randomUUID()}.pdf`);

    mockStoredFile({ bytes: new Uint8Array([1, 2, 3]), contentType: "video/mp4", pathname: video });

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname: video }),
    ).resolves.toStrictEqual({ status: "unsupported" });

    mockStoredFile({
      bytes: new TextEncoder().encode("not really a PDF"),
      contentType: "application/pdf",
      pathname: pdf,
    });

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname: pdf }),
    ).resolves.toStrictEqual({ status: "unsupported" });

    await expectNoSource({ userId: user.id });

    expect(setTtl).not.toHaveBeenCalled();
  });

  it("refuses an image whose file signature differs from its declared type", async () => {
    const { pathname, user } = await signedIn();
    const file = pathname(`notes-${randomUUID()}.png`);

    const bytes = await sharp({ create: { background: "white", channels: 3, height: 8, width: 8 } })
      .jpeg()
      .toBuffer();

    mockStoredFile({ bytes, contentType: "image/png", pathname: file });

    await expect(
      registerSourceUpload({ kind: "file", language: "pt", pathname: file }),
    ).resolves.toStrictEqual({ status: "unsupported" });

    await expectNoSource({ userId: user.id });

    await expect(
      prisma.followUp.count({ where: { kind: "readUpload", userId: user.id } }),
    ).resolves.toBe(0);
  });

  it("says a link is missing when the page can't be fetched, and counts it as an upload", async () => {
    const { user } = await signedIn();
    servePage(new PageResponse("Gone", { status: 404 }));

    await expect(
      registerSourceUpload({ kind: "link", language: "pt", url: "https://example.com/gone" }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expectNoSource({ uploads: 1, userId: user.id });
  });

  it("refuses a link to something other than a page, PDF or text, and a page without text, counting each", async () => {
    const { user } = await signedIn();

    servePage(
      new PageResponse(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } }),
    );

    await expect(
      registerSourceUpload({ kind: "link", language: "pt", url: "https://example.com/chart.png" }),
    ).resolves.toStrictEqual({ status: "unsupported" });

    servePage(new PageResponse("<div></div>", { headers: { "content-type": "text/html" } }));

    await expect(
      registerSourceUpload({ kind: "link", language: "pt", url: "https://example.com/empty" }),
    ).resolves.toStrictEqual({ status: "unsupported" });

    await expectNoSource({ uploads: 2, userId: user.id });
  });
});
