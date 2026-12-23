import { createDocumentUploadAction } from "@/lib/dashboard/document-actions";
import { type addLessonPictureAction } from "@/lib/dashboard/picture-actions";

/** Straight from the browser to our storage, as a document goes, then read as a lesson's picture. */
export async function sendPicture({
  add,
  file,
  lessonId,
}: {
  add: typeof addLessonPictureAction;
  file: File;
  lessonId: string;
}): Promise<Awaited<ReturnType<typeof addLessonPictureAction>> | null> {
  const upload = await createDocumentUploadAction(file.name);

  if (!upload) {
    return null;
  }

  const stored = await fetch(upload.url, { body: file, headers: upload.headers, method: "PUT" });
  return stored.ok ? add({ lessonId, pathname: upload.pathname }) : null;
}
