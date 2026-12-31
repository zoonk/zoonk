"use client";

import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { sendFromBrowser } from "../../lib/api/browser-api";
import { uploadForPage } from "../../lib/goals/goal-uploads";

export const PICTURE_TYPES = "image/jpeg,image/png,image/webp";

/** `refused`: it can't be on a public page. `unreadable`: not a picture we can open. */
export type PictureOutcome = "failed" | "limited" | "refused" | "saved" | "unreadable";

const OUTCOMES: Readonly<Record<string, PictureOutcome>> = {
  PICTURE_REFUSED: "refused",
  PICTURE_UNREADABLE: "unreadable",
};

async function readOutcome(response: Response | null): Promise<PictureOutcome> {
  if (response?.ok) {
    return "saved";
  }

  if (response?.status === httpStatus.tooManyRequests) {
    return "limited";
  }

  const { data } = await safeAsync<unknown>(async () => response?.json());
  const code = isJsonObject(data) ? getString(data.error, "code") : null;
  return (code && OUTCOMES[code]) || "failed";
}

/** The photo, or the picture of one project. */
type PicturePath = "/v1/me/page/photo" | `/v1/me/page/projects/${string}/picture`;

/** Where the file waits, or null when it couldn't be sent. Deleted within a day when no page takes it. */
export async function uploadPicture(file: File): Promise<string | null> {
  const { data } = await safeAsync(() => uploadForPage(file));
  return data;
}

/** `uploading`: the file's upload when it began earlier. One that failed is tried again. */
export async function sendPicture({
  file,
  path,
  uploading,
}: {
  file: File;
  path: PicturePath;
  uploading?: Promise<string | null> | null;
}): Promise<PictureOutcome> {
  const pathname = (await uploading) ?? (await uploadPicture(file));

  return pathname
    ? readOutcome(await sendFromBrowser({ body: { pathname }, method: "PUT", path }))
    : "failed";
}

export async function removePicture(path: PicturePath): Promise<PictureOutcome> {
  return readOutcome(await sendFromBrowser({ method: "DELETE", path }));
}
