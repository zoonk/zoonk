import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { type UnusableMark, readMark } from "../../images/read-mark";
import { uploadImage } from "../../images/upload-image";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { sitePageTags } from "../sites/get-site";

/** Puts a picture an admin chose in every place the company's mark shows; null goes back to its initials. */
export async function changeBrandLogo({
  image,
  organizationId,
}: {
  image: Uint8Array | null;
  organizationId?: string;
}): Promise<BrandRefusal | UnusableMark | { status: "subscriptionNeeded" } | { status: "saved" }> {
  const editor = await getBrandEditor({ organizationId, role: "admin" });

  if (editor.status !== "ready") {
    return editor;
  }

  const read = image && (await readMark(image));

  if (read && "status" in read) {
    return read;
  }

  const id = editor.organizationId;
  const uploaded = read && (await uploadImage({ fileName: `brands/${id}/logo.webp`, image: read }));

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
