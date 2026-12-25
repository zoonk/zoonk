import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { uploadImage } from "../../images/upload-image";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { drawLogo } from "../logo/draw-logo";
import { sitePageTags } from "../sites/get-site";

/** A smaller picture blurs on a phone. */
const MIN_EDGE = 96;

type Refused = { status: "tooSmall" | "unreadable" };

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
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  const read = image && (await readLogo(image));

  if (read && "status" in read) {
    return read;
  }

  const id = actor.organizationId;
  const uploaded = read && (await uploadImage({ fileName: `brands/${id}/logo.webp`, image: read }));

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
