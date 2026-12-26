import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { takeBackWork } from "@zoonk/core/schools/work/give-work";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** A route and not an action: "Undo" is pressed on the page that comes after the one that gave the work. */
export const POST = appPostRoute("takeBackWorkRoute", async (request) => {
  const sent = takeBackWork.input.safeParse(await readJsonBody(request));

  if (!sent.success) {
    await logRefusedInput("takeBackWorkRoute", sent.error);
    return { status: "invalid" };
  }

  return changeSchool(takeBackWork, sent.data);
});
