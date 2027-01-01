import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { uploadOptimizedImage } from "../../images/upload-optimized-image";
import { fetchDocument } from "../sources/fetch-document";

/**
 * Our own copy, rasterized: a site's SVG could carry scripts, and its address can change or vanish.
 * Throws when the download, conversion or upload fails, so the caller's step retries it.
 */
export async function copyProductPicture({
  productId,
  url,
}: {
  productId: string;
  url: string;
}): Promise<string> {
  const fetched = await fetchDocument(url);

  if (!fetched.contentType.startsWith("image/")) {
    throw new Error(`Not an image: ${fetched.url}`);
  }

  return uploadOptimizedImage({
    fileName: `products/${productId}/image.webp`,
    image: fetched.bytes,
  });
}

/** Internal workflow bridge for research. Keeps an image the product already has. */
export async function copyProductImage({
  imageUrl,
  productId,
}: {
  imageUrl: string;
  productId: string;
}): Promise<void> {
  const product = await db.query.products.findFirst({
    columns: { imageUrl: true },
    where: { id: productId },
  });

  if (!product || product.imageUrl) {
    return;
  }

  const copied = await copyProductPicture({ productId, url: imageUrl });

  await db
    .update(tables.products)
    .set({ imageUrl: copied })
    .where(
      matching.products({
        id: productId,
        imageUrl: { isNull: true },
        organization: {
          OR: [
            { brandSite: false },
            { brandSite: { claimedAt: { isNull: true }, removedAt: { isNull: true } } },
          ],
        },
      }),
    );
}
