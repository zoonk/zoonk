import { mistakePlaceInputSchema } from "@zoonk/core/mistakes/contract";
import { updateMistakePracticePlace } from "@zoonk/core/mistakes/update-mistake-practice-place";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

export const POST = appPostRoute("mistakePracticePlaceRoute", async (request) => {
  const input = mistakePlaceInputSchema.safeParse(await readJsonBody(request));

  if (!input.success) {
    await logRefusedInput("mistakePracticePlaceRoute", input.error);
    return null;
  }

  return updateMistakePracticePlace(input.data);
});
