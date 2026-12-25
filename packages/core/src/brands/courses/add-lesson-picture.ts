import "server-only";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { mapJsonStrings } from "@zoonk/utils/json";
import { reportFailure } from "@zoonk/utils/logger";
import { OWN_FILES_WEB_PATH, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import sharp from "sharp";
import { z } from "zod";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { optimizeImage } from "../../images/optimize-image";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { uploadImageFile } from "../../library/media/_utils/save-image-asset";
import { matchesSourceImageSignature } from "../../library/sources/source-image-signature";
import {
  type UploadedBlob,
  deleteUploadedBlob,
  readUploadedBlob,
} from "../../library/sources/upload-blob";
import { repairNullCharacters } from "../../library/steps/contract/normalize-step-content";
import { type BrandRefusal } from "../_utils/brand-actor";
import { isCompanyFile } from "../documents/_utils/company-file";

/** Twice what the widest screen of a lesson draws. */
const EDGE = 1600;
/** A smaller picture blurs on a phone. */
const MIN_EDGE = 200;
/** A picture that opens to more than this would take the server's memory. */
const MAX_PIXELS = 100_000_000;
const MAX_PATHNAME = 500;

const pictureSchema = z.strictObject({
  lessonId: uuidSchema(),
  pathname: z.string().min(1).max(MAX_PATHNAME),
});

type Refused = { status: "tooSmall" | "unreadable" };

/** The picture as a lesson shows it: upright, no larger than it's drawn, and without what the camera wrote in it. */
async function readPicture({ bytes, contentType }: UploadedBlob): Promise<Buffer | Refused> {
  if (!matchesSourceImageSignature({ bytes, contentType })) {
    return { status: "unreadable" };
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this file can't be used.
  const { data: read } = await safeAsync(() =>
    sharp(bytes, { limitInputPixels: MAX_PIXELS }).metadata(),
  );

  if (!read) {
    return { status: "unreadable" };
  }

  if (Math.max(read.width, read.height) < MIN_EDGE) {
    return { status: "tooSmall" };
  }

  const { data } = await optimizeImage({
    background: "white",
    image: bytes,
    limitInputPixels: MAX_PIXELS,
    maxEdge: EDGE,
  });

  return data ?? { status: "unreadable" };
}

/**
 * Keeps a picture someone sent for one of their lessons, for them to put on a screen. Nobody sees it
 * until that lesson is published, and a team's lesson keeps it to the team.
 */
export async function addLessonPicture({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<
  | BrandRefusal
  | Refused
  | { picture: { id: string; url: string }; status: "added" }
  | { status: "invalid" | "subscriptionNeeded" }
> {
  const editor = await getCompanyEditor({ needsPlan: true, organizationId: asked, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const { organizationId } = editor;
  const parsed = pictureSchema.safeParse(mapJsonStrings(input, repairNullCharacters));

  if (!parsed.success || !isCompanyFile({ organizationId, pathname: parsed.data.pathname })) {
    return { status: "invalid" };
  }

  const { lessonId, pathname } = parsed.data;

  const lesson = await db.query.lessons.findFirst({
    columns: { visibility: true },
    where: { id: lessonId, organizationId, ownerId: { isNull: true } },
  });

  if (!lesson) {
    return { status: "notFound" };
  }

  // Theirs could be a document's file, which stays: only one nobody registered is a picture's.
  const isDocument = await db.$count(
    tables.brandDocuments,
    matching.brandDocuments({ OR: [{ replacementUrl: pathname }, { url: pathname }] }),
  );

  const blob = isDocument === 0 ? await readUploadedBlob(pathname) : null;

  if (!blob) {
    return { status: "invalid" };
  }

  const read = await readPicture(blob);
  const { error } = await safeAsync(() => deleteUploadedBlob(pathname));

  if (error) {
    reportFailure("A picture's upload stayed after it was read; it expires in a day", { error });
  }

  if ("status" in read) {
    return read;
  }

  const teamOnly = lesson.visibility === "private";
  const teamId = teamOnly ? organizationId : null;
  const file = await uploadImageFile({ image: read, readers: { ownerId: null, teamId } });

  const { id } = foundRow(
    await db
      .insert(tables.mediaAssets)
      .values({
        ...file,
        kind: "image",
        mimeType: "image/webp",
        model: COMPANY_WRITER,
        organizationId,
        promptVersion: "upload",
        reuseKey: scopeCompanyKey({ key: `image:upload:${pathname}`, organizationId, teamOnly }),
        runId: "upload",
        visibility: teamOnly ? "private" : "public",
      })
      .returning(),
  );

  return {
    picture: { id, url: toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url: file.url }) },
    status: "added",
  };
}
