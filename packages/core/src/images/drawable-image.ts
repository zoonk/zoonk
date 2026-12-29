import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { cacheLife } from "next/cache";
import { optimizeImage } from "./optimize-image";

export async function fetchImage(url: string): Promise<Buffer | null> {
  const { data, error } = await safeAsync(async () => {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Image request failed with ${response.status}`);
    }

    return Buffer.from(await response.arrayBuffer());
  });

  if (error) {
    logWarning("Share card image unavailable; drawing without it:", error);
  }

  return data;
}

/**
 * `next/og` leaves a WebP blank without an error, and every picture we store is one. It also shrinks
 * a picture with jagged edges, so a small drawing passes twice its size as `maxEdge`.
 */
export async function getPngDataUrl({
  image,
  maxEdge,
}: {
  image: Buffer;
  maxEdge?: number;
}): Promise<string | null> {
  const { data, error } = await optimizeImage({ format: "png", image, maxEdge });

  if (error) {
    logWarning("Share card image couldn't be converted; drawing without it:", error);
    return null;
  }

  return `data:image/png;base64,${data.toString("base64")}`;
}

/**
 * The same from where the picture is stored. Null when there's none, or it couldn't be read. Cached,
 * since Next.js keeps a static picture and refuses a route that fetches while it's drawn.
 */
export async function readPngDataUrl({
  maxEdge,
  url,
}: {
  maxEdge?: number;
  url: string | null;
}): Promise<string | null> {
  "use cache";

  const image = url && (await fetchImage(url));

  // A picture never changes at its address, but one that couldn't be read may be there soon.
  if (url && !image) {
    cacheLife("minutes");
  } else {
    cacheLife("max");
  }

  return image ? getPngDataUrl({ image, maxEdge }) : null;
}
