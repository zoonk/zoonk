import {
  type AttachAnswer,
  type PictureFiles,
} from "@zoonk/editor/page-lesson/page-lesson-actions";
import { createAttachmentUploadAction } from "./attachment-actions";
import { addLessonPictureAction } from "./lesson-actions";

type Sent = { pathname: string } | { status: Exclude<AttachAnswer["status"], "added"> };

/** Straight from the browser to our storage. */
async function sendFile(file: Blob): Promise<Sent> {
  const answer = await createAttachmentUploadAction({ contentType: file.type });

  if (answer.status !== "ready") {
    return { status: answer.status === "limited" ? "limited" : "failed" };
  }

  const { headers, pathname, url } = answer.upload;
  const stored = await fetch(url, { body: file, headers, method: "PUT" });
  return stored.ok ? { pathname } : { status: "failed" };
}

const PROBLEMS: Partial<Record<string, Exclude<AttachAnswer["status"], "added">>> = {
  clipTooLong: "unreadable",
  clipUnreadable: "unreadable",
  pictureNotFromClip: "unreadable",
  tooSmall: "tooSmall",
  unreadable: "unreadable",
};

/** Sends a picture, or a clip and its still, and keeps them for a lesson to show. */
export async function attachPicture({ clip, id, still }: PictureFiles): Promise<AttachAnswer> {
  const [picture, moving] = await Promise.all([sendFile(still), clip ? sendFile(clip.file) : null]);

  if ("status" in picture) {
    return picture;
  }

  if (moving && "status" in moving) {
    return moving;
  }

  const answer = await addLessonPictureAction({
    id,
    picture: picture.pathname,
    ...(moving && { clip: moving.pathname }),
  });

  return answer.status === "added"
    ? { picture: answer.attachment, status: "added" }
    : { status: PROBLEMS[answer.status] ?? "failed" };
}
