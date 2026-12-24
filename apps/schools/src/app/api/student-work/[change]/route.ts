import { type ChangeCapability } from "@zoonk/core/schools/access/define-school-capability";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { finishReading, startReading } from "@zoonk/core/schools/reading/read-aloud";
import { switchSigning } from "@zoonk/core/schools/signing/switch-signing";
import { takeCertificate } from "@zoonk/core/schools/student/own-certificates";
import { pickBuddy } from "@zoonk/core/schools/student/pick-buddy";
import { answerTest, beatTest, handInTest, startTest } from "@zoonk/core/schools/tests/take-test";
import {
  handIn,
  keepDraft,
  removeWorkFile,
  takeBackHandIn,
} from "@zoonk/core/schools/work/hand-in";
import { answerPractice, finishPractice, startPractice } from "@zoonk/core/schools/work/practice";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** What a student does in work they were given, each by its capability's own name. */
const CHANGES = new Map<string, ChangeCapability>(
  [
    answerPractice,
    answerTest,
    beatTest,
    finishPractice,
    finishReading,
    handIn,
    handInTest,
    keepDraft,
    pickBuddy,
    removeWorkFile,
    startPractice,
    startReading,
    startTest,
    switchSigning,
    takeBackHandIn,
    takeCertificate,
  ].map((change) => [change.name, change]),
);

export const POST = appPostRoute<{ change: string }>(
  "studentWorkRoute",
  async (request, { change }) => {
    const capability = CHANGES.get(change);
    const sent = capability?.input.safeParse(await readJsonBody(request));

    if (!capability || !sent?.success) {
      if (sent?.error) {
        await logRefusedInput("studentWorkRoute", sent.error);
      }

      return { status: "invalid" };
    }

    return changeSchool(capability, sent.data);
  },
);
