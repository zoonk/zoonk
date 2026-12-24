import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import {
  type answerTraining,
  type finishTraining,
  type keepTrainingClock,
  type keepTrainingPlace,
  type startTraining,
} from "@zoonk/core/schools/training/play-training";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { type LessonPlayerAdapters } from "@zoonk/player/lesson/lesson-player-types";
import { type z } from "zod";
import { toCompletion } from "../lesson/to-completion";

type Changes = {
  answerTraining: typeof answerTraining;
  finishTraining: typeof finishTraining;
  keepTrainingClock: typeof keepTrainingClock;
  keepTrainingPlace: typeof keepTrainingPlace;
  startTraining: typeof startTraining;
};

/** Null when it didn't get through, which the player sends again. */
function changeTraining<Name extends keyof Changes>(
  name: Name,
  body: z.input<Changes[Name]["input"]>,
  { keepalive }: { keepalive?: boolean } = {},
): Promise<SchoolAnswer<z.output<Changes[Name]["output"]>> | null> {
  return postToApp({ body, keepalive, path: `/api/training/${name}` });
}

type FinishedTraining = z.output<typeof finishTraining.output>;

type Finished = NonNullable<FinishedTraining["finished"]>;
export type TrainingLessonEnd = Pick<FinishedTraining, "certificate"> & { finished: Finished };

/** Each question by the first answer to it, as the server counts them. */
function countFirst(verdicts: ReadonlyMap<string, boolean>): Finished {
  const right = [...verdicts.values()].filter(Boolean).length;
  return { right, waiting: 0, wrong: verdicts.size - right };
}

/** Kept in the school's records without what they answered, and never in their own Zoonk account. */
export function createTrainingAdapters({
  courseId,
  learnerId,
  lessonId,
  onEnd,
  schoolId,
  version,
}: {
  courseId: string;
  learnerId: string;
  lessonId: string;
  onEnd: (end: TrainingLessonEnd) => void;
  schoolId: string;
  version: number;
}): LessonPlayerAdapters {
  const inCourse = { courseId, lessonId, schoolId, version };
  // Once it ends the server has none of these, and the reply that said how it went may never arrive.
  const verdicts = new Map<string, boolean>();

  const keep = (
    stepId: string,
    { checked, isCorrect }: { checked: boolean; isCorrect: boolean },
  ) => {
    if (checked && !verdicts.has(stepId)) {
      verdicts.set(stepId, isCorrect);
    }
  };

  return {
    checkStep: async ({ answer, attemptId, durationMs, retryRound, runId, stepId, usedHelp }) => {
      const sent = await changeTraining("answerTraining", {
        answer,
        attemptId,
        durationMs,
        retryRound,
        runId,
        schoolId,
        stepId,
        usedHelp,
      });

      if (sent?.status !== "ready") {
        // A session that ended may come back, so it's worth another try.
        return { status: sent && sent.status !== "signedOut" ? "refused" : "failed" };
      }

      const { outcome } = sent.data;

      if (outcome.status !== "checked") {
        return { status: "refused" };
      }

      keep(stepId, outcome.result);
      return outcome;
    },
    completeLesson: async ({ runId, skippedWritingStepIds }) => {
      const sent = await noteAppWrite(
        changeTraining("finishTraining", { ...inCourse, runId, skippedWritingStepIds }),
      );

      if (sent?.status !== "ready") {
        return { status: "failed" };
      }

      const { certificate, hadEnded } = sent.data;
      const finished = hadEnded ? countFirst(verdicts) : sent.data.finished;

      if (!finished) {
        return { status: "incomplete" };
      }

      onEnd({ certificate, finished });
      return { completion: toCompletion(finished), status: "completed" };
    },
    startLesson: async () => {
      const sent = await noteAppWrite(changeTraining("startTraining", inCourse));

      if (sent?.status !== "ready") {
        return { reason: sent && sent.status !== "signedOut" ? "notFound" : "failed" };
      }

      verdicts.clear();

      for (const { counted, isCorrect, result, stepId } of sent.data.run.answers) {
        keep(stepId, { checked: counted ?? result.checked, isCorrect });
      }

      return {
        ...sent.data.run,
        clockId: sent.data.clockId,
        hyperdrive: { knownStepIds: [], streak: 0 },
        learnerId,
        reason: "started",
        saved: false,
      };
    },
    updateLessonClock: async (clock) => {
      const sent = await changeTraining(
        "keepTrainingClock",
        { clock, schoolId },
        { keepalive: true },
      );

      return sent?.status === "ready" ? sent.data : null;
    },
    updateLessonPlace: async ({ place, runId }) => {
      const sent = await changeTraining(
        "keepTrainingPlace",
        { lessonId, place, runId, schoolId, version },
        { keepalive: true },
      );

      return sent?.status === "ready" ? sent.data : null;
    },
  };
}
