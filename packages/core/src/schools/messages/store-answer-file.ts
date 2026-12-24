import "server-only";
import { randomUUID } from "node:crypto";
import { get } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { type OwnFile } from "../../files/read-own-file";
import { takeTry } from "../access/daily-tries";
import { type Unusable, type Upload, putFile, readUpload } from "../work/keep-file";
import { type StoredFile, getAnswerFolder, signAnswerFile } from "./message-files";

/** For one copy of a message. A family sends a paper or two, or says it again. */
const MOST_A_DAY = 20;

export type StoredAnswerFile =
  | Unusable
  | { file: StoredFile; status: "ready" }
  | { status: "tooMany" };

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
  const kept = await readUpload(upload);

  if (kept.status !== "ready") {
    return kept;
  }

  const pathname = `${getAnswerFolder({ deliveryId, schoolId })}/${randomUUID()}.${kept.ending}`;
  await putFile(pathname, kept.body);

  return { file: { pathname, proof: signAnswerFile({ deliveryId, pathname }) }, status: "ready" };
}

/**
 * The same for whoever has the message's page open. A forwarded link is anybody's, so it can fill nobody's
 * storage, and what it uses up is never a reply that came from the family's own phone.
 */
export async function storeSentFile(
  sent: Parameters<typeof storeAnswerFile>[0],
): Promise<StoredAnswerFile> {
  const key = `school-answer-file:${sent.deliveryId}`;

  // One that can't be read counts too: reading it is what costs.
  return (await takeTry({ key, limit: MOST_A_DAY }))
    ? storeAnswerFile(sent)
    : { status: "tooMany" };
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
