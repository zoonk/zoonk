"use client";

import {
  addAttachmentAction,
  createAttachmentUploadAction,
} from "@/lib/dashboard/attachment-actions";

const STILL_TYPE = "image/png";

export const isClip = (file: Blob) => file.type.startsWith("video/");

/** A clip's first frame, whole, which stands for it wherever it doesn't move. */
async function takeStill(clip: Blob): Promise<Blob | null> {
  const video = document.createElement("video");
  const url = URL.createObjectURL(clip);
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  const isReady = await new Promise<boolean>((resolve) => {
    video.addEventListener("loadeddata", () => resolve(true), { once: true });
    video.addEventListener("error", () => resolve(false), { once: true });
  });

  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;

  if (isReady) {
    canvas.getContext("2d")?.drawImage(video, 0, 0);
  }

  URL.revokeObjectURL(url);

  if (!isReady) {
    return null;
  }

  return new Promise((resolve) => {
    canvas.toBlob(resolve, STILL_TYPE);
  });
}

/** Sends a file straight to our storage, and answers the name it has there. */
async function sendFile(file: Blob) {
  const answer = await createAttachmentUploadAction({ contentType: file.type });

  if (answer.status !== "ready") {
    return { status: answer.status };
  }

  const { headers, pathname, url } = answer.upload;
  const stored = await fetch(url, { body: file, headers, method: "PUT" });
  return stored.ok ? { pathname, status: "sent" as const } : { status: "failed" as const };
}

/** Keeps a picture, or a clip with a still of it, under the id an AI already writes with. */
export async function sendPicture({ file, id }: { file: Blob; id: string }) {
  const still = isClip(file) ? await takeStill(file) : file;

  if (!still) {
    return { status: "clipUnreadable" as const };
  }

  const [picture, clip] = await Promise.all([
    sendFile(still),
    isClip(file) ? sendFile(file) : null,
  ]);

  if (picture.status !== "sent") {
    return picture;
  }

  if (clip && clip.status !== "sent") {
    return clip;
  }

  return addAttachmentAction({
    id,
    picture: picture.pathname,
    ...(clip && { clip: clip.pathname }),
  });
}
