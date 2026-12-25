import "server-only";
import { type IssuedSignedToken, issueSignedToken } from "@vercel/blob";
import { db, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { getSourceUploadFolder, isFileInFolder } from "@zoonk/utils/user-blobs";
import { type RefusedUsage } from "../../entitlements/contract";
import { releaseUpload, reserveUpload } from "../../entitlements/upload-usage";
import { reserveSketchPhoto } from "../../lesson-player/_utils/sketch-upload";
import { getLearnerSession } from "../../users/get-session";
import { type SketchUpload, sketchPhotoSchema } from "../activities/sketch-contract";
import { GUEST_MAX_UPLOAD_BYTES } from "./guest-material-bounds";
import {
  MAX_SKETCH_PHOTO_BYTES,
  MAX_SOURCE_UPLOAD_BYTES,
  SOURCE_UPLOAD_CONTENT_TYPES,
} from "./source-limits";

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
 * Direct-to-Blob uploads avoid the platform's 4.5 MB function-request limit; signing holds a
 * material slot until registration or token expiry. Sketch photos expire without registration.
 */
export async function createSourceUploadToken({
  pathname,
  sketch,
}: {
  sketch?: SketchUpload;
  pathname: string;
}): Promise<SourceUploadToken> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isOwnUploadPathname({ pathname, userId: session.user.id })) {
    return { status: "invalidPathname" };
  }

  if (Boolean(sketch) !== sketchPhotoSchema.shape.pathname.safeParse(pathname).success) {
    return { status: "invalidPathname" };
  }

  const expiresAt = new Date(Date.now() + TOKEN_LIFETIME_MS);

  const reservation = sketch
    ? await reserveSketchPhoto({
        pathname,
        sketch,
        ttlMs: TOKEN_LIFETIME_MS,
        userId: session.user.id,
      })
    : await reserveUpload({ expiresAt, targetId: getUploadClaimId(pathname) });

  if (reservation.status !== "allowed") {
    return reservation;
  }

  const materialBytes = session.user.isAnonymous ? GUEST_MAX_UPLOAD_BYTES : MAX_SOURCE_UPLOAD_BYTES;

  const { data: token, error } = await safeAsync(() =>
    issueSignedToken({
      allowedContentTypes: sketch ? ["image/jpeg"] : [...SOURCE_UPLOAD_CONTENT_TYPES],
      maximumSizeInBytes: sketch ? MAX_SKETCH_PHOTO_BYTES : materialBytes,
      operations: ["put"],
      pathname,
      validUntil: reservation.expiresAt.getTime(),
      ...getPrivateBlobStore(),
    }),
  );

  if (error) {
    if (sketch) {
      await db
        .delete(tables.workClaims)
        .where(matching.workClaims({ key: reservation.recordId, userId: session.user.id }));
    } else {
      await releaseUpload(reservation.recordId, { signing: true });
    }

    throw error;
  }

  return { status: "ready", token, urlOptions: UPLOAD_URL_OPTIONS };
}
