import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import sharp from "sharp";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { optimizeImage } from "../../images/optimize-image";
import { uploadImage } from "../../images/upload-image";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { sitePageTags } from "../sites/get-site";

/** Twice what the largest mark on a page draws. */
const EDGE = 512;
/** A smaller picture blurs on a phone. */
const MIN_EDGE = 96;
/** A picture that opens to more than this would take the server's memory. */
const MAX_PIXELS = 50_000_000;
/** An SVG can point at files and addresses, so only pictures made of pixels are read. */
const FORMATS: ReadonlySet<string> = new Set(["avif", "gif", "heif", "jpeg", "png", "webp"]);

type Refused = { status: "subscriptionNeeded" | "tooSmall" | "unreadable" };

async function readLogo(image: Uint8Array): Promise<Buffer | Refused> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this file can't be used.
  const { data: read } = await safeAsync(() =>
    sharp(image, { limitInputPixels: MAX_PIXELS }).metadata(),
  );

  if (!read || !FORMATS.has(read.format)) {
    return { status: "unreadable" };
  }

  if (Math.min(read.width, read.height) < MIN_EDGE) {
    return { status: "tooSmall" };
  }

  const { data } = await optimizeImage({ image, limitInputPixels: MAX_PIXELS, maxEdge: EDGE });
  return data ?? { status: "unreadable" };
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

  await prisma.organization.update({ data: { logo: uploaded?.data ?? null }, where: { id } });
  revalidateCourseContent(sitePageTags(id));

  return { status: "saved" };
}
