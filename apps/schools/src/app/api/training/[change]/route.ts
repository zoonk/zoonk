import { type ChangeCapability } from "@zoonk/core/schools/access/define-school-capability";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import {
  answerTraining,
  finishTraining,
  keepTrainingClock,
  keepTrainingPlace,
  startTraining,
} from "@zoonk/core/schools/training/play-training";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** What a teacher does in a lesson of their own, each by its capability's own name. */
const CHANGES = new Map<string, ChangeCapability>(
  [answerTraining, finishTraining, keepTrainingClock, keepTrainingPlace, startTraining].map(
    (change) => [change.name, change],
  ),
);

export const POST = appPostRoute<{ change: string }>(
  "trainingRoute",
  async (request, { change }) => {
    const capability = CHANGES.get(change);
    const sent = capability?.input.safeParse(await readJsonBody(request));

    if (!capability || !sent?.success) {
      if (sent?.error) {
        await logRefusedInput("trainingRoute", sent.error);
      }

      return { status: "invalid" };
    }

    return changeSchool(capability, sent.data);
  },
);
