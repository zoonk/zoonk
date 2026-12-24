import "server-only";
import { found, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { uploadImage } from "../../images/upload-image";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { drawLogo } from "../logo/draw-logo";
import { sitePageTags } from "../sites/get-site";

/** A smaller picture blurs on a phone. */
const MIN_EDGE = 96;

type Refused = { status: "subscriptionNeeded" | "tooSmall" | "unreadable" };

async function readLogo(image: Uint8Array): Promise<Buffer | Refused> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this file can't be used.
  const { data: logo } = await safeAsync(() => drawLogo(image));

  if (!logo) {
    return { status: "unreadable" };
  }

  return logo.edge < MIN_EDGE ? { status: "tooSmall" } : logo.image;
}

/** Puts a picture an admin chose in every place the company's mark shows; null goes back to its initials. */
export async function changeBrandLogo({
  image,
  organizationId,
}: {
  image: Uint8Array | null;
  organizationId?: string;
}): Promise<BrandRefusal | Refused | { status: "saved" }> {
  const editor = await getBrandEditor({ organizationId, role: "admin" });

  if (editor.status !== "ready") {
    return editor;
  }

  const read = image && (await readLogo(image));

  if (read && "status" in read) {
    return read;
  }

  const id = editor.organizationId;
  const uploaded = read && (await uploadImage({ fileName: `brands/${id}/logo.webp`, image: read }));

  if (uploaded?.error) {
    throw uploaded.error;
  }

  await found(
    prisma.orm.public.Organization.where({ id }).updateAll({
      logo: uploaded?.data ?? null,
      logoOwedAt: null,
    }),
  );

  revalidateCourseContent(sitePageTags(id));

  return { status: "saved" };
}
