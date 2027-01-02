import { randomUUID } from "node:crypto";
import {
  type GetBlobResult,
  type PutBlobResult,
  del,
  get,
  head,
  issueSignedToken,
  list,
  presignUrl,
  put,
} from "@vercel/blob";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { vi } from "vitest";

export function storedAt({ pathname, url }: { pathname: string; url: string }): PutBlobResult {
  return {
    contentDisposition: "inline",
    contentType: "",
    downloadUrl: url,
    etag: "",
    pathname,
    url,
  };
}

export function storeBlobUploads({ url }: { url?: string } = {}): void {
  vi.mocked(put).mockImplementation(async (pathname) =>
    storedAt({ pathname, url: url ?? `https://blob.test/${randomUUID()}-${pathname}` }),
  );
}

/** A place a browser could send a file to, for whoever asks for one. */
export function signUploadPlaces(): void {
  vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");

  vi.mocked(issueSignedToken).mockResolvedValue({
    clientSigningToken: "test",
    delegationToken: "test",
    validUntil: Date.now() + MS_PER_HOUR,
  });

  vi.mocked(presignUrl).mockResolvedValue({ presignedUrl: "https://blob.test/place" });
}

/** Something else happens while the next file is on its way to the store. */
export function duringNextUpload(act: (pathname: string) => Promise<unknown>): void {
  const store = vi.mocked(put).getMockImplementation();

  vi.mocked(put).mockImplementationOnce(async (...sent) => {
    await act(sent[0]);
    return store?.(...sent) ?? Promise.reject(new Error("No store"));
  });
}

/** The next file is stored, and only the store's answer gets lost. */
export function loseNextAnswer(): void {
  const store = vi.mocked(put).getMockImplementation();

  vi.mocked(put).mockImplementationOnce(async (...sent) => {
    await store?.(...sent);
    throw new Error("The answer got lost");
  });
}

export function serveStoredFile(file: { data: Uint8Array; mediaType: string }) {
  const read = vi.fn(
    async (_url: string) =>
      new Response(new Uint8Array(file.data), { headers: { "content-type": file.mediaType } }),
  );

  vi.stubGlobal("fetch", read);
  return read;
}

/** A stored file as the private store returns it. */
export function toGetResult({
  bytes,
  contentType,
  pathname,
  size = bytes.byteLength,
  url = pathname,
}: {
  bytes: Uint8Array;
  contentType: string;
  pathname: string;
  size?: number;
  url?: string;
}): GetBlobResult {
  return {
    blob: {
      cacheControl: "",
      contentDisposition: "inline",
      contentType,
      downloadUrl: url,
      etag: "",
      pathname,
      size,
      uploadedAt: new Date(),
      url,
    },
    headers: new Headers(),
    statusCode: 200,
    stream: new Blob([new Uint8Array(bytes)]).stream(),
  };
}

export function mockUploadedFile(file: {
  bytes: Uint8Array;
  contentType: string;
  pathname: string;
  size?: number;
}): string {
  const url = `https://store.private.blob.vercel-storage.com/${file.pathname}`;
  const { contentType, pathname, size = file.bytes.byteLength } = file;

  const stored = {
    ...storedAt({ pathname, url }),
    cacheControl: "",
    contentType,
    size,
    uploadedAt: new Date(),
  };

  vi.mocked(get).mockImplementation(async () => toGetResult({ ...file, url }));
  vi.mocked(head).mockResolvedValue(stored);
  return url;
}

export function keepPrivateBlobsInMemory(
  seeded: Record<string, { bytes: Uint8Array; contentType: string }> = {},
) {
  vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
  const blobs = new Map(Object.entries(seeded));

  vi.mocked(put).mockImplementation(async (pathname, body, options) => {
    if (!Buffer.isBuffer(body)) {
      throw new TypeError("The in-memory store keeps only buffers.");
    }

    blobs.set(pathname, { bytes: new Uint8Array(body), contentType: options?.contentType ?? "" });

    return storedAt({ pathname, url: pathname });
  });

  vi.mocked(get).mockImplementation(async (pathname) => {
    const blob = blobs.get(pathname);
    return blob ? toGetResult({ ...blob, pathname }) : null;
  });

  if (vi.isMockFunction(del)) {
    vi.mocked(del).mockImplementation(async (pathnames) => {
      for (const pathname of [pathnames].flat()) {
        blobs.delete(pathname);
      }
    });
  }

  return blobs;
}

/** The same, for what also looks for and lists files. */
export function keepBlobStoreInMemory() {
  const blobs = keepPrivateBlobsInMemory();

  vi.mocked(list).mockImplementation(async ({ prefix = "" } = {}) => ({
    blobs: [...blobs]
      .filter(([pathname]) => pathname.startsWith(prefix))
      .map(([pathname, { bytes }]) => ({
        downloadUrl: pathname,
        etag: "",
        pathname,
        size: bytes.byteLength,
        uploadedAt: new Date(),
        url: pathname,
      })),
    hasMore: false,
  }));

  vi.mocked(head).mockImplementation(async (pathname) => {
    const blob = blobs.get(pathname);

    if (!blob) {
      throw new Error("The requested blob does not exist");
    }

    return {
      ...storedAt({ pathname, url: pathname }),
      cacheControl: "",
      contentType: blob.contentType,
      size: blob.bytes.byteLength,
      uploadedAt: new Date(),
    };
  });

  return blobs;
}
