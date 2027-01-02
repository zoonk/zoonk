import { sendToStorage } from "@zoonk/utils/send-to-storage";
import { type LessonEditorActions } from "./lesson-actions";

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

  const pathname =
    answer.status === "ready" ? await sendToStorage({ file, place: answer.upload }) : null;

  return pathname ? addPicture({ lessonId, pathname }) : null;
}
