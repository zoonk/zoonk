import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { uploadImage } from "../../images/upload-image";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { readSentLogo } from "../logo/read-sent-logo";
import { sitePageTags } from "../sites/get-site";

type Refused = { status: "subscriptionNeeded" | "tooSmall" | "unreadable" };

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

  const read = image && (await readSentLogo(image));

  if (read && read.status !== "ready") {
    return read;
  }

  const id = editor.organizationId;

  const uploaded =
    read && (await uploadImage({ fileName: `brands/${id}/logo.webp`, image: read.image }));

  if (uploaded?.error) {
    throw uploaded.error;
  }

  await prisma.organization.update({
    data: { logo: uploaded?.data ?? null, logoOwedAt: null },
    where: { id },
  });

  revalidateCourseContent(sitePageTags(id));

  return { status: "saved" };
}
