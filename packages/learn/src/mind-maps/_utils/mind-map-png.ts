"use client";

import { safeAsync } from "@zoonk/utils/error";

async function toPng(src: string): Promise<Blob> {
  const response = await fetch(src, { credentials: "same-origin" });

  if (!response.ok) {
    throw new Error(`The map's picture answered ${response.status}`);
  }

  const bitmap = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The map couldn't be drawn as PNG"))),
      "image/png",
    );
  });
}

function save({ blob, fileName }: { blob: Blob; fileName: string }) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  link.click();
  // The click starts the download in this task; the address can go once it's handed over.
  setTimeout(() => URL.revokeObjectURL(href), 0);
}

/**
 * Maps are stored as WebP, which many apps people paste a map into can't open, so the download is
 * drawn again as PNG in the browser. False when that failed, so the caller can fall back to the
 * stored file.
 */
export async function downloadMindMapPng({
  fileName,
  src,
}: {
  fileName: string;
  src: string;
}): Promise<boolean> {
  const { data: blob } = await safeAsync(() => toPng(src));

  if (!blob) {
    return false;
  }

  save({ blob, fileName });
  return true;
}
