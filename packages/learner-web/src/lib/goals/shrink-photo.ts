"use client";

import { safeAsync } from "@zoonk/utils/error";
import { redrawPhoto } from "@zoonk/utils/redraw-photo";

/** Long enough on its longest side for small print on a page to stay readable. */
const MAX_SIDE = 2400;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

async function redraw(file: File): Promise<File> {
  const blob = await redrawPhoto({ file, longestSide: MAX_SIDE });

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
