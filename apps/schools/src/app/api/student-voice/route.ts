import { hearPiece } from "@zoonk/core/schools/reading/hear-piece";
import { MAX_PIECE_BYTES } from "@zoonk/core/schools/reading/piece-of-voice";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";
import { isUuid } from "@zoonk/utils/uuid";

const MOST_PIECES = 1000;

/** A few seconds of a student reading aloud. They're heard here and gone: nothing stores or logs them. */
export const POST = appPostRoute("studentVoiceRoute", async (request) => {
  const form = await request.formData();
  const [attemptId, audio, workId] = [form.get("attempt"), form.get("audio"), form.get("work")];
  const number = Number(form.get("number"));

  if (
    !(audio instanceof File) ||
    audio.size > MAX_PIECE_BYTES ||
    !isUuid(attemptId) ||
    !isUuid(workId) ||
    !Number.isInteger(number) ||
    number < 0 ||
    number > MOST_PIECES
  ) {
    return { status: "invalid" };
  }

  return hearPiece({ attemptId, audio: new Uint8Array(await audio.arrayBuffer()), number, workId });
});
