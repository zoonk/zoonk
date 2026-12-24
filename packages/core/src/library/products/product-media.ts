import "server-only";
import { and, or, prisma } from "@zoonk/db";
import { optimizeImage } from "../../images/optimize-image";
import { uploadImage } from "../../images/upload-image";
import { fetchDocument } from "../sources/fetch-document";

/**
 * Our own copy, rasterized: a site's SVG could carry scripts, and its address can change or vanish.
 * Throws when the download, conversion or upload fails, so the caller's step retries it.
 */
async function copyImage({ fileName, url }: { fileName: string; url: string }): Promise<string> {
  const fetched = await fetchDocument(url);

  if (!fetched.contentType.startsWith("image/")) {
    throw new Error(`Not an image: ${fetched.url}`);
  }

  const optimized = await optimizeImage({ image: Buffer.from(fetched.bytes) });

  if (optimized.error) {
    throw optimized.error;
  }

  const uploaded = await uploadImage({ fileName, image: optimized.data });

  if (uploaded.error) {
    throw uploaded.error;
  }

  return uploaded.data;
}

/** Internal workflow bridge for research. Keeps an image the product already has. */
export async function copyProductImage({
  imageUrl,
  productId,
}: {
  imageUrl: string;
  productId: string;
}): Promise<void> {
  const product = await prisma.orm.public.Product.where({ id: productId })
    .select("imageUrl")
    .first();

  if (!product || product.imageUrl) {
    return;
  }

  const copied = await copyImage({ fileName: `products/${productId}/image.webp`, url: imageUrl });

  await prisma.orm.public.Product.where((row) =>
    and(
      row.id.eq(productId),
      row.imageUrl.isNull(),
      row.organization.some((organization) =>
        or(
          organization.brandSite.none(),
          organization.brandSite.some((brandSite) =>
            and(brandSite.claimedAt.isNull(), brandSite.removedAt.isNull()),
          ),
        ),
      ),
    ),
  ).updateAndCount({ imageUrl: copied });
}
