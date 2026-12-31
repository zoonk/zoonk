const QUALITY = 0.85;

/** The photo as a JPEG whose longest side fits. Null, or a rejection, when this browser can't draw it. */
export async function redrawPhoto({
  file,
  longestSide,
}: {
  file: File;
  longestSide: number;
}): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, longestSide / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");

  if (context) {
    // A JPEG has no see-through pixels, and would draw them black.
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  }

  bitmap.close();

  return context
    ? new Promise((resolve) => {
        canvas.toBlob(resolve, "image/jpeg", QUALITY);
      })
    : null;
}
