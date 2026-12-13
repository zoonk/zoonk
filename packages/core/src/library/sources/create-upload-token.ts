import "server-only";
import { type IssuedSignedToken, issueSignedToken } from "@vercel/blob";
import { safeAsync } from "@zoonk/utils/error";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { getSourceUploadFolder, isFileInFolder } from "@zoonk/utils/user-blobs";
import { type RefusedUsage } from "../../entitlements/contract";
import { releaseUpload, reserveUpload } from "../../entitlements/upload-usage";
import { getSession } from "../../users/get-session";
import { GUEST_MAX_UPLOAD_BYTES } from "./guest-material-bounds";
import { MAX_SOURCE_UPLOAD_BYTES, SOURCE_UPLOAD_CONTENT_TYPES } from "./source-contract";

const TOKEN_LIFETIME_MINUTES = 15;
const TOKEN_LIFETIME_MS = TOKEN_LIFETIME_MINUTES * 60 * 1000;

/** Clients register a file right after uploading it, which keeps it; one never registered, or one we couldn't read, expires. */
const UNREGISTERED_UPLOAD_DAYS = 1;

const UPLOAD_URL_OPTIONS = {
  addRandomSuffix: false,
  allowOverwrite: false,
  ttlDays: UNREGISTERED_UPLOAD_DAYS,
};

export type SourceUploadToken =
  | { status: "unauthorized" }
  | { status: "invalidPathname" }
  | RefusedUsage
  | { status: "ready"; token: IssuedSignedToken; urlOptions: typeof UPLOAD_URL_OPTIONS };

const PRINTABLE_ASCII = /^[ -~]+$/u;

/** ASCII only: Blob's SDK fails to sign any other path (see `getSourceUploadPathname`). */
export function isOwnUploadPathname({
  pathname,
  userId,
}: {
  pathname: string;
  userId: string;
}): boolean {
  return (
    PRINTABLE_ASCII.test(pathname) &&
    isFileInFolder({ folder: getSourceUploadFolder(userId), pathname })
  );
}

export function getUploadClaimId(key: string): string {
  return getHashedUuid(key);
}

/**
 * Direct-to-Blob uploads avoid the platform's 4.5 MB function-request limit; signing holds an
 * upload until the token expires or registration takes it. A guest's token takes a smaller file, which Blob enforces.
 */
export async function createSourceUploadToken({
  pathname,
}: {
  pathname: string;
}): Promise<SourceUploadToken> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isOwnUploadPathname({ pathname, userId: session.user.id })) {
    return { status: "invalidPathname" };
  }

  const decision = await reserveUpload({
    expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS),
    targetId: getUploadClaimId(pathname),
  });

  if (decision.status !== "allowed") {
    return decision;
  }

  const { data: token, error } = await safeAsync(() =>
    issueSignedToken({
      allowedContentTypes: [...SOURCE_UPLOAD_CONTENT_TYPES],
      maximumSizeInBytes: session.user.isAnonymous
        ? GUEST_MAX_UPLOAD_BYTES
        : MAX_SOURCE_UPLOAD_BYTES,
      operations: ["put"],
      pathname,
      validUntil: decision.expiresAt.getTime(),
      ...getPrivateBlobStore(),
    }),
  );

  if (error) {
    await releaseUpload(decision.recordId, { signing: true });
    throw error;
  }

  return { status: "ready", token, urlOptions: UPLOAD_URL_OPTIONS };
}
