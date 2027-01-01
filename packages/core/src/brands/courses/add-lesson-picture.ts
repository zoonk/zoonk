import "server-only";
import { db, foundRow, tables } from "@zoonk/db";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { mapJsonStrings } from "@zoonk/utils/json";
import { OWN_FILES_WEB_PATH, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { uploadImageFile } from "../../library/media/_utils/save-image-asset";
import { repairNullCharacters } from "../../library/steps/contract/normalize-step-content";
import { type BrandRefusal } from "../_utils/brand-actor";
import { cleanPicture } from "../attachments/_utils/clean-picture";
import { deleteSentFile, readSentFile } from "../attachments/_utils/sent-file";

const MAX_PATHNAME = 500;

const pictureSchema = z.strictObject({
  lessonId: uuidSchema(),
  pathname: z.string().min(1).max(MAX_PATHNAME),
});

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
  | { picture: { id: string; url: string }; status: "added" }
  | { status: "invalid" | "subscriptionNeeded" | "tooSmall" | "unreadable" }
> {
  const editor = await getCompanyEditor({ needsPlan: true, organizationId: asked, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const { organizationId } = editor;
  const parsed = pictureSchema.safeParse(mapJsonStrings(input, repairNullCharacters));

  if (!parsed.success) {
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

  const sent = await readSentFile({ organizationId, pathname });

  if (!sent) {
    return { status: "invalid" };
  }

  const read = await cleanPicture(sent);
  await deleteSentFile(pathname);

  if ("status" in read) {
    return read;
  }

  const teamOnly = lesson.visibility === "private";
  const teamId = teamOnly ? organizationId : null;
  const file = await uploadImageFile({ image: read.bytes, readers: { ownerId: null, teamId } });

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
