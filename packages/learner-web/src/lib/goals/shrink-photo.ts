"use client";

import { safeAsync } from "@zoonk/utils/error";

/** Long enough on its longest side for small print on a page to stay readable. */
const MAX_SIDE = 2400;
const QUALITY = 0.85;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function scaledSize({ height, width }: { height: number; width: number }) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  return { height: Math.round(height * scale), width: Math.round(width * scale) };
}

async function redraw(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const size = scaledSize(bitmap);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");

  if (context) {
    // A JPEG has no see-through pixels, and would draw them black.
    context.fillStyle = "white";
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
  }

  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", QUALITY);
  });

  if (!blob || blob.size >= file.size) {
    return file;
  }

  const name = file.name.replace(/\.[^.]+$/u, "") || "photo";
  return new File([blob], `${name}.jpg`, { lastModified: file.lastModified, type: "image/jpeg" });
}

/**
 * A phone's camera photo is several megabytes, more than a guest's upload takes and slower to send
 * on a phone, so a photo is drawn again smaller before it leaves the device. Anything else, and a
 * photo that can't be redrawn, goes as it is.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!PHOTO_TYPES.has(file.type)) {
    return file;
  }

  const { data } = await safeAsync(() => redraw(file));
  return data ?? file;
}
