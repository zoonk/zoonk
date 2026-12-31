import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { PermanentDocumentError, fetchDocument } from "../../../library/sources/fetch-document";
import { matchesSourceImageSignature } from "../../../library/sources/source-image-signature";
import { isGooglePicture } from "../../_utils/uploaded-picture";

/** Somebody waits for it. */
const DEADLINE_MS = 8000;
const MAX_BYTES = 10_000_000;

/** Google's address ends in the size it sends, 96 pixels when someone signs up. */
const SIZE = /[=]s\d+(?<crop>-c)?$/u;
const LARGE = "=s640$<crop>";

/** Null when the picture is gone from there, or isn't one we can open. */
export async function fetchGooglePicture(url: string): Promise<Uint8Array | null> {
  const { data, error } = await safeAsync(() =>
    fetchDocument(url.replace(SIZE, LARGE), {
      allowRedirect: (target) => isGooglePicture(target.toString()),
      deadlineMs: DEADLINE_MS,
      maxBytes: MAX_BYTES,
    }),
  );

  if (error instanceof PermanentDocumentError) {
    logWarning("Someone's picture is gone from their Google account");
    return null;
  }

  if (error) {
    throw error;
  }

  return matchesSourceImageSignature(data) ? data.bytes : null;
}
