import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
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

/** `next/og` leaves a WebP blank without an error, and every picture we store is one. */
export async function getPngDataUrl({ image }: { image: Buffer }): Promise<string | null> {
  const { data, error } = await optimizeImage({ format: "png", image, quality: 92 });

  if (error) {
    logWarning("Share card image couldn't be converted; drawing without it:", error);
    return null;
  }

  return `data:image/png;base64,${data.toString("base64")}`;
}
