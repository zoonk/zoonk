import { MAX_SPOKEN_AUDIO_BYTES } from "@zoonk/core/library/language/spoken-answer-contract";
import { sendSpokenLine } from "@zoonk/core/schools/language/say-line";
import { appPostRoute } from "@zoonk/learner-web/lib/http/app-post-route";

export const POST = appPostRoute("studentLineRoute", async (request) => {
  const form = await request.formData();
  const audio = form.get("audio");

  if (!(audio instanceof File) || audio.size > MAX_SPOKEN_AUDIO_BYTES) {
    return { status: "failed" };
  }

  const result = await sendSpokenLine.run(
    {
      attemptId: form.get("attemptId"),
      durationMs: Number(form.get("durationMs")),
      stepId: form.get("stepId"),
      usedHelp: form.has("usedHelp") ? form.get("usedHelp") === "true" : undefined,
      workId: form.get("workId"),
    },
    {
      files: [{ bytes: new Uint8Array(await audio.arrayBuffer()), name: "line", type: audio.type }],
    },
  );

  if (result.status === "ready") {
    return { grade: result.data, status: "graded" };
  }

  return { status: "reason" in result && result.reason === "unheard" ? "unheard" : "noSpeech" };
});
