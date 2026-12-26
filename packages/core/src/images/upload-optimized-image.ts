import { optimizeImage } from "./optimize-image";
import { uploadImage } from "./upload-image";

/** Throws when the conversion or the upload fails, so the caller's step retries it. */
export async function uploadOptimizedImage({
  fileName,
  image,
}: {
  fileName: string;
  image: Uint8Array;
}): Promise<string> {
  const optimized = await optimizeImage({ image });

  if (optimized.error) {
    throw optimized.error;
  }

  const upload = await uploadImage({ fileName, image: optimized.data });

  if (upload.error) {
    throw upload.error;
  }

  return upload.data;
}
