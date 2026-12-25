import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { saveMarks } from "@zoonk/core/schools/marks/save-marks";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** A route and not an action, whose answer would hold the whole page again for each mark typed. */
export const POST = appPostRoute("marksRoute", async (request) => {
  const sent = saveMarks.input.safeParse(await readJsonBody(request));

  if (!sent.success) {
    await logRefusedInput("marksRoute", sent.error);
    return { status: "invalid" };
  }

  return changeSchool(saveMarks, sent.data);
});
