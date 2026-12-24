import "server-only";
import { type z } from "zod";
import { saveFeedbackMessage } from "../../feedback/_utils/save-feedback-message";
import { keepUploadedBlob } from "../../library/sources/upload-blob";
import { changeOwn } from "../access/run-own-capability";
import { sayItsWrong } from "./say-its-wrong";

/**
 * For an action: keeps the photo that arrived, and tells our own team when the lesson is ours, with neither the
 * person nor the company.
 */
export async function sendItsWrong({
  company,
  input,
}: {
  company: string;
  input: z.input<typeof sayItsWrong.input>;
}) {
  const sent = await changeOwn(sayItsWrong, { company, input });

  if (sent.status !== "ready" || !sent.data.isNew) {
    return sent;
  }

  await Promise.all([
    input.photo ? keepUploadedBlob(input.photo) : null,
    sent.data.isOurs
      ? saveFeedbackMessage({
          context: { contentId: input.lessonId, contentKind: "lesson", platform: "web" },
          email: null,
          message: input.words,
          userId: null,
        })
      : null,
  ]);

  return sent;
}
