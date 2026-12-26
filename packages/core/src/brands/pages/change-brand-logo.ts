import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { uploadImage } from "../../images/upload-image";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { readSentLogo } from "../logo/read-sent-logo";
import { sitePageTags } from "../sites/get-site";

type Refused = { status: "tooSmall" | "unreadable" };

/** Puts a picture an admin chose in every place the company's mark shows; null goes back to its initials. */
export async function changeBrandLogo({
  image,
  organizationId,
}: {
  image: Uint8Array | null;
  organizationId?: string;
}): Promise<BrandRefusal | Refused | { status: "saved" }> {
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  const read = image && (await readSentLogo(image));

  if (read && read.status !== "ready") {
    return read;
  }

  const id = actor.organizationId;

  const uploaded =
    read && (await uploadImage({ fileName: `brands/${id}/logo.webp`, image: read.image }));

  if (uploaded?.error) {
    throw uploaded.error;
  }

  foundRow(
    await db
      .update(tables.organizations)
      .set({ logo: uploaded?.data ?? null, logoOwedAt: null })
      .where(eq(tables.organizations.id, id))
      .returning({ id: tables.organizations.id }),
  );

  revalidateCourseContent(sitePageTags(id));

  return { status: "saved" };
}
