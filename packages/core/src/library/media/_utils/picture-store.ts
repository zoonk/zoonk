import { reportFailure } from "@zoonk/utils/logger";
import { isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";

let missingStoreLogged = false;

export function canStorePicture(readerId: string | null): boolean {
  if (!readerId || isPrivateBlobStoreConfigured()) {
    return true;
  }

  if (!missingStoreLogged) {
    missingStoreLogged = true;

    reportFailure(
      "Private course pictures are off: the private Blob store isn't configured. Set PRIVATE_BLOB_STORE_ID. Their screens show the picture's description instead.",
    );
  }

  return false;
}
