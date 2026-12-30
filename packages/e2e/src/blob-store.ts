import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";

/**
 * Next's E2E alias replaces Vercel Blob with this folder, which the test's browser shares: it takes
 * the files a page uploads and serves the pictures a page shows (`openBlobs`).
 */
const FOLDER = join(tmpdir(), "zoonk-e2e-blobs");
const PRIVATE_HOST = "e2e.private.blob.vercel-storage.com";
const [PUBLIC_HOST] = PUBLIC_IMAGE_HOSTS;

/** Where a page's browser sends an upload, which only a test answers. */
export const UPLOAD_ORIGIN = `https://${PRIVATE_HOST}`;

if (process.env.NEXT_RUNTIME && process.env.E2E_TESTING !== "true") {
  throw new Error("The folder in place of Vercel Blob is restricted to E2E builds.");
}

type Access = "private" | "public";
type Body = Blob | Uint8Array | string;

/** @public */
export class BlobNotFoundError extends Error {
  override readonly name = "BlobNotFoundError";
}

const toPathname = (urlOrPathname: string) =>
  URL.canParse(urlOrPathname) ? new URL(urlOrPathname).pathname.slice(1) : urlOrPathname;

const toFile = (pathname: string) => join(FOLDER, encodeURIComponent(pathname));

export async function writeBlob({
  body,
  contentType,
  pathname,
}: {
  body: Uint8Array;
  contentType: string;
  pathname: string;
}): Promise<void> {
  await mkdir(FOLDER, { recursive: true });
  await writeFile(toFile(pathname), body);
  await writeFile(`${toFile(pathname)}.type`, contentType);
}

export async function readBlob(
  urlOrPathname: string,
): Promise<{ body: Buffer; contentType: string } | null> {
  const file = toFile(toPathname(urlOrPathname));

  try {
    const [body, contentType] = await Promise.all([
      readFile(file),
      readFile(`${file}.type`, "utf8"),
    ]);
    return { body, contentType };
  } catch {
    return null;
  }
}

function describe({
  access,
  contentType,
  pathname,
  size = 0,
}: {
  access: Access;
  contentType: string;
  pathname: string;
  size?: number;
}) {
  const url = `https://${access === "private" ? PRIVATE_HOST : PUBLIC_HOST}/${pathname}`;

  return {
    cacheControl: "",
    contentDisposition: "inline",
    contentType,
    downloadUrl: url,
    etag: `"${pathname}"`,
    pathname,
    size,
    uploadedAt: new Date(),
    url,
  };
}

/** @public */
export async function put(
  pathname: string,
  body: Body,
  { access, contentType = "application/octet-stream" }: { access: Access; contentType?: string },
) {
  const bytes = new Uint8Array(await new Response(body as BodyInit).arrayBuffer());
  await writeBlob({ body: bytes, contentType, pathname });
  return describe({ access, contentType, pathname, size: bytes.byteLength });
}

/** @public */
export async function get(urlOrPathname: string, { access }: { access: Access }) {
  const pathname = toPathname(urlOrPathname);
  const found = await readBlob(pathname);

  return (
    found && {
      blob: describe({ access, contentType: found.contentType, pathname, size: found.body.length }),
      headers: new Headers(),
      statusCode: 200,
      stream: new Blob([new Uint8Array(found.body)]).stream(),
    }
  );
}

/** @public */
export async function head(urlOrPathname: string) {
  const pathname = toPathname(urlOrPathname);
  const found = await readBlob(pathname);

  if (!found) {
    throw new BlobNotFoundError(pathname);
  }

  const { body, contentType } = found;
  return describe({ access: "private", contentType, pathname, size: body.length });
}

/** @public */
export async function del(urlsOrPathnames: readonly string[] | string): Promise<void> {
  await Promise.all(
    [urlsOrPathnames].flat().flatMap((name) => {
      const file = toFile(toPathname(name));
      return [rm(file, { force: true }), rm(`${file}.type`, { force: true })];
    }),
  );
}

/** @public */
export async function list({ prefix = "" }: { prefix?: string } = {}) {
  await mkdir(FOLDER, { recursive: true });
  const names = await readdir(FOLDER);

  return {
    blobs: names
      .filter((name) => !name.endsWith(".type"))
      .map((name) => decodeURIComponent(name))
      .filter((pathname) => pathname.startsWith(prefix))
      .map((pathname) => describe({ access: "private", contentType: "", pathname })),
    hasMore: false,
  };
}

/** @public */
export async function setTtl(): Promise<void> {
  await Promise.resolve();
}

/** @public */
export async function issueSignedToken({ pathname }: { pathname: string }) {
  return Promise.resolve({ pathname });
}

/** @public */
export async function presignUrl(_token: unknown, { pathname }: { pathname: string }) {
  return Promise.resolve({ presignedUrl: `${UPLOAD_ORIGIN}/${pathname}` });
}
