import "server-only";
import { issueSignedToken, presignUrl } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";

const TOKEN_LIFETIME_MS = 900_000;
const UNREGISTERED_UPLOAD_DAYS = 1;
/** What the SDK sends with its own uploads; a request without it is refused. */
const BLOB_API_VERSION = "13";

export type PrivateUpload = { headers: Record<string, string>; pathname: string; url: string };

/**
 * A place for one file, which whoever has it sends straight to our private storage. A file nobody
 * registers is deleted in a day.
 */
export async function createPrivateUpload({
  contentTypes,
  maxBytes,
  pathname,
}: {
  contentTypes: readonly string[];
  maxBytes: number;
  pathname: string;
}): Promise<PrivateUpload> {
  const store = getPrivateBlobStore();
  const validUntil = Date.now() + TOKEN_LIFETIME_MS;

  const token = await issueSignedToken({
    allowedContentTypes: [...contentTypes],
    maximumSizeInBytes: maxBytes,
    operations: ["put"],
    pathname,
    validUntil,
    ...store,
  });

  const { presignedUrl } = await presignUrl(token, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: false,
    operation: "put",
    pathname,
    ttlDays: UNREGISTERED_UPLOAD_DAYS,
    validUntil,
  });

  return {
    headers: {
      "x-api-version": BLOB_API_VERSION,
      "x-vercel-blob-access": "private",
      "x-vercel-blob-store-id": store.storeId.replace(/^store_/u, ""),
    },
    pathname,
    url: presignedUrl,
  };
}
