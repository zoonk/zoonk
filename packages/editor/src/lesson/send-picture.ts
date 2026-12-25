import { type LessonEditorActions } from "./lesson-actions";

/** Straight from the browser to our storage, as a document goes, then read as a lesson's picture. */
export async function sendPicture({
  actions: { addPicture, createUpload },
  file,
  lessonId,
}: {
  actions: Pick<LessonEditorActions, "addPicture" | "createUpload">;
  file: File;
  lessonId: string;
}): Promise<Awaited<ReturnType<LessonEditorActions["addPicture"]>> | null> {
  const answer = await createUpload(file.name);

  if (answer.status !== "ready") {
    return null;
  }

  const { upload } = answer;
  const stored = await fetch(upload.url, { body: file, headers: upload.headers, method: "PUT" });
  return stored.ok ? addPicture({ lessonId, pathname: upload.pathname }) : null;
}
