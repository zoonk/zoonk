import "server-only";
import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { isUuid } from "@zoonk/utils/uuid";
import { uploadImage } from "../../images/upload-image";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { type UnusablePicture, readMark } from "../logo/read-mark";

/**
 * Keeps a picture someone picked for a product. It shows once a change puts it there by its id,
 * which is what the team can undo.
 */
export async function addProductPicture({
  image,
  organizationId: asked,
  productId,
}: {
  image: Uint8Array;
  organizationId?: string;
  productId: string;
}): Promise<BrandRefusal | UnusablePicture | { id: string; status: "added" }> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;

  const product = isUuid(productId)
    ? await db.query.products.findFirst({
        columns: { id: true },
        where: { archivedAt: { isNull: true }, id: productId, organizationId },
      })
    : undefined;

  if (!product) {
    return { status: "notFound" };
  }

  const mark = await readMark(image, { crops: true });

  if ("status" in mark) {
    return mark;
  }

  const upload = await uploadImage({ fileName: `products/${product.id}/image.webp`, image: mark });

  if (upload.error) {
    throw upload.error;
  }

  const { id } = foundRow(
    await db
      .insert(tables.mediaAssets)
      .values({
        kind: "image",
        mimeType: "image/webp",
        model: COMPANY_WRITER,
        organizationId,
        promptVersion: "upload",
        reuseKey: scopeCompanyKey({
          key: `image:product:${randomUUID()}`,
          organizationId,
          teamOnly: false,
        }),
        runId: "upload",
        url: upload.data,
      })
      .returning({ id: tables.mediaAssets.id }),
  );

  return { id, status: "added" };
}
