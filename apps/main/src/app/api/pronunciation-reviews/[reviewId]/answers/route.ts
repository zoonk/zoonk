import { answerPronunciationReview } from "@zoonk/core/language/pronunciation/answer-pronunciation-review";
import { pronunciationAnswerFieldsSchema } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { type PronunciationAnswerOutcome } from "@zoonk/learn/language/pronunciation/pronunciation-review-screen";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

function readField(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : undefined;
}

/**
 * A route, not a Server Action, so the upload holds up nothing else on the screen and a recording up
 * to the grader's size limit fits (a Server Action takes 1 MB).
 */
export const POST = appPostRoute<{ reviewId: string }>(
  "pronunciationAnswerRoute",
  async (request, { reviewId }): Promise<PronunciationAnswerOutcome> => {
    // oxlint-disable-next-line zoonk/no-silent-catch -- An upload cut off mid-body is a failed answer the learner records again.
    const form = await request.formData().catch(() => null);

    if (!form) {
      return { status: "failed" };
    }

    const audio = form.get("audio");

    const fields = pronunciationAnswerFieldsSchema.safeParse({
      attemptId: readField(form, "attemptId"),
      durationMs: readField(form, "durationMs"),
      goalId: readField(form, "goalId"),
      micStartupMs: readField(form, "micStartupMs"),
      roundId: readField(form, "roundId"),
      timeZone: readField(form, "timeZone"),
    });

    if (!(audio instanceof Blob) || !fields.success) {
      await logRefusedInput("pronunciationAnswerRoute", fields.error);
      return { status: "failed" };
    }

    const result = await answerPronunciationReview({
      audio: { bytes: new Uint8Array(await audio.arrayBuffer()), mediaType: audio.type },
      fields: fields.data,
      reviewId,
    });

    if (
      result.status === "graded" ||
      result.status === "missedStart" ||
      result.status === "noSpeech" ||
      result.status === "signUpRequired"
    ) {
      return result;
    }

    return { status: "failed" };
  },
);
