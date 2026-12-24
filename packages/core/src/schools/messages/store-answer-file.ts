import "server-only";
import { randomUUID } from "node:crypto";
import { get, put } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { type OwnFile } from "../../files/read-own-file";
import { optimizeImage } from "../../images/optimize-image";
import { returnTry, takeTry } from "../access/daily-tries";
import { MAX_WORK_FILE_BYTES, getWorkFileType, pickEnding } from "../work/work-file-names";
import { type StoredFile, getAnswerFolder, signAnswerFile } from "./message-files";

/** Small print on a doctor's note stays readable. */
const PHOTO_EDGE = 2400;
const MAX_PIXELS = 50_000_000;
/** For one copy of a message. A family sends a paper or two, or says it again. */
const MOST_A_DAY = 20;

type Upload = { bytes: Uint8Array; name: string; type: string };

export type StoredAnswerFile =
  | { file: StoredFile; status: "ready" }
  | { status: "tooBig" | "tooMany" | "unreadable" };

async function toKept({ bytes, name, type }: Upload) {
  if (type.startsWith("image/")) {
    const { data } = await optimizeImage({
      image: bytes,
      limitInputPixels: MAX_PIXELS,
      maxEdge: PHOTO_EDGE,
    });

    return data && { body: data, ending: "webp" };
  }

  const ending = bytes.byteLength > 0 ? pickEnding({ name, type }) : null;
  return ending && { body: Buffer.from(bytes), ending };
}

/** Private, and only what the answer that names it opens. A photo is drawn again without where it was taken. */
export async function storeAnswerFile({
  deliveryId,
  schoolId,
  upload,
}: {
  deliveryId: string;
  schoolId: string;
  upload: Upload;
}): Promise<StoredAnswerFile> {
  if (upload.bytes.byteLength > MAX_WORK_FILE_BYTES) {
    return { status: "tooBig" };
  }

  const kept = await toKept(upload);

  if (!kept) {
    return { status: "unreadable" };
  }

  const pathname = `${getAnswerFolder({ deliveryId, schoolId })}/${randomUUID()}.${kept.ending}`;

  await put(pathname, kept.body, {
    access: "private",
    addRandomSuffix: false,
    contentType: getWorkFileType(pathname) ?? undefined,
    ...getPrivateBlobStore(),
  });

  return { file: { pathname, proof: signAnswerFile({ deliveryId, pathname }) }, status: "ready" };
}

/**
 * The same for whoever has the message's page open. A forwarded link is anybody's, so it can fill nobody's
 * storage, and what it uses up is never a reply that came from the family's own phone.
 */
export async function storeSentFile(
  sent: Parameters<typeof storeAnswerFile>[0],
): Promise<StoredAnswerFile> {
  const tryId = await takeTry({ key: `school-answer-file:${sent.deliveryId}`, limit: MOST_A_DAY });

  if (!tryId) {
    return { status: "tooMany" };
  }

  const stored = await storeAnswerFile(sent);

  if (stored.status !== "ready") {
    await returnTry(tryId);
  }

  return stored;
}

/** For a capability that already said this person may have it. */
export async function openStoredFile(
  pathname: string,
  ifNoneMatch: string | null,
): Promise<OwnFile> {
  const result = await get(pathname, {
    access: "private",
    ifNoneMatch: ifNoneMatch ?? undefined,
    ...getPrivateBlobStore(),
  });

  if (!result) {
    return { status: "notFound" };
  }

  const { contentType, etag } = result.blob;

  return result.stream === null
    ? { etag, status: "notModified" }
    : { contentType: contentType ?? "", etag, status: "ready", stream: result.stream };
}
