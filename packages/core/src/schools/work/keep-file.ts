import "server-only";
import { put } from "@vercel/blob";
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

/** Private: only a capability that says who may see it opens it. The same path again is the same file. */
export async function putFile(pathname: string, body: Buffer): Promise<void> {
  await put(pathname, body, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: getWorkFileType(pathname) ?? undefined,
    ...getPrivateBlobStore(),
  });
}
