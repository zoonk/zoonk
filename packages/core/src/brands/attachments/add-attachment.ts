import "server-only";
import { BRAND_PROPOSE_SCOPE } from "@zoonk/auth/brand-access-contract";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { type PrivateUpload, createPrivateUpload } from "../_utils/private-upload";
import { claimAttachmentFile } from "./_utils/claim-attachment";
import { deleteSentFile, readSentFile } from "./_utils/sent-file";
import { findAttachment, storeAttachment } from "./_utils/store-attachment";
import {
  ATTACHMENT_FILES,
  type Attachment,
  type AttachmentProblem,
  attachmentSchema,
  attachmentUploadSchema,
} from "./contract";

type Request = { input: unknown; organizationId?: string };

/** Anyone on the team, or their AI, before any plan too. */
function getSender(organizationId?: string) {
  return getBrandActor({ organizationId, role: "member", toolScope: BRAND_PROPOSE_SCOPE });
}

/** A place for one picture or clip, which goes straight to our private storage. */
export async function createAttachmentUpload({ input, organizationId: asked }: Request): Promise<
  | BrandRefusal
  /** `limited`: the company sent enough files today. */
  | { status: "invalid" | "limited" }
  | { status: "ready"; upload: PrivateUpload }
> {
  const actor = await getSender(asked);

  if (actor.status !== "ready") {
    return actor;
  }

  const parsed = attachmentUploadSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { organizationId } = actor;

  if (!(await claimAttachmentFile(organizationId))) {
    return { status: "limited" };
  }

  const { contentType } = parsed.data;
  const { ending, maxBytes } = ATTACHMENT_FILES[contentType];

  const upload = await createPrivateUpload({
    contentTypes: [contentType],
    maxBytes,
    pathname: getSourceUploadPathname({ fileName: `picture.${ending}`, userId: organizationId }),
  });

  return { status: "ready", upload };
}

/**
 * Keeps a real picture of the product, or a clip and one of its frames, for a screen to take by its
 * id. Only the team sees it until a lesson that shows it goes live, and nothing can change it.
 */
export async function addAttachment({
  input,
  organizationId: asked,
}: Request): Promise<
  | BrandRefusal
  | { attachment: Attachment; status: "added" }
  | { status: AttachmentProblem | "invalid" }
> {
  const actor = await getSender(asked);

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;
  const parsed = attachmentSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { clip: clipPathname, id, picture: picturePathname } = parsed.data;
  const earlier = id ? await findAttachment({ id, organizationId }) : null;

  if (earlier) {
    return { attachment: earlier, status: "added" };
  }

  const [picture, clip] = await Promise.all([
    readSentFile({ organizationId, pathname: picturePathname }),
    clipPathname ? readSentFile({ organizationId, pathname: clipPathname }) : undefined,
  ]);

  if (!picture || clip === null) {
    return { status: "invalid" };
  }

  const stored = await storeAttachment({ actor, clip, id, picture });

  await Promise.all(
    [picturePathname, clipPathname ?? []].flat().map((pathname) => deleteSentFile(pathname)),
  );

  if (!stored) {
    return { status: "invalid" };
  }

  return "status" in stored ? stored : { attachment: stored, status: "added" };
}
