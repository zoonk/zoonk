import { type ChangeCapability } from "@zoonk/core/schools/access/define-school-capability";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { finishReading, startReading } from "@zoonk/core/schools/reading/read-aloud";
import { answerTest, beatTest, handInTest, startTest } from "@zoonk/core/schools/tests/take-test";
import {
  handIn,
  keepDraft,
  removeWorkFile,
  takeBackHandIn,
} from "@zoonk/core/schools/work/hand-in";
import { answerPractice, finishPractice, startPractice } from "@zoonk/core/schools/work/practice";
import { startFirstRead } from "@zoonk/core/schools/writing/read-writing";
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
    removeWorkFile,
    startPractice,
    startReading,
    startTest,
    takeBackHandIn,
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

    const answer = await changeSchool(capability, sent.data);

    if (answer.status === "ready" && handIn.output.safeParse(answer.data).data?.isToRead) {
      startFirstRead();
    }

    return answer;
  },
);
