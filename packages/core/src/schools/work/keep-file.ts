import "server-only";
import { head, put } from "@vercel/blob";
import { safeAsync } from "@zoonk/utils/error";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { optimizeImage } from "../../images/optimize-image";
import { findEnding } from "./find-ending";
import { MAX_WORK_FILE_BYTES, type WorkFileEnding, getWorkFileType } from "./work-file-names";

/** Small handwriting and small print stay readable. */
const PHOTO_EDGE = 2400;
const MAX_PIXELS = 50_000_000;

export type Upload = { bytes: Uint8Array; name: string };
export type Unusable = { status: "tooBig" | "unreadable" };

export type UsableFile = { body: Buffer; ending: WorkFileEnding; status: "ready" };

/** What of an upload can be kept. A photo is drawn again, which drops where and when it was taken. */
export async function readUpload({ bytes, name }: Upload): Promise<Unusable | UsableFile> {
  if (bytes.byteLength > MAX_WORK_FILE_BYTES) {
    return { status: "tooBig" };
  }

  const ending = findEnding({ bytes, name });

  if (ending === "image") {
    const { data } = await optimizeImage({
      image: bytes,
      limitInputPixels: MAX_PIXELS,
      maxEdge: PHOTO_EDGE,
    });

    return data ? { body: data, ending: "webp", status: "ready" } : { status: "unreadable" };
  }

  return ending ? { body: Buffer.from(bytes), ending, status: "ready" } : { status: "unreadable" };
}

/** Private: only a capability that says who may see it opens it. One that's there is never written over. */
export async function putFile(pathname: string, body: Buffer): Promise<void> {
  await put(pathname, body, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: false,
    contentType: getWorkFileType(pathname) ?? undefined,
    ...getPrivateBlobStore(),
  });
}

/** For what may be sent twice, such as a sheet whose first answer got lost: the first one stays as it was. */
export async function putFileOnce(pathname: string, body: Buffer): Promise<void> {
  // One that isn't there yet is an error for the store.
  const { data: stored, error: isMissing } = await safeAsync(() =>
    head(pathname, getPrivateBlobStore()),
  );

  if (isMissing || !stored) {
    await putFile(pathname, body);
  }
}
