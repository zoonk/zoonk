import { type LibraryLessonCompletion } from "@zoonk/core/lesson-player/contract";
import { type LessonClockOutcome } from "@zoonk/core/lesson-player/update-lesson-clock";
import { type LessonPlaceOutcome } from "@zoonk/core/lesson-player/update-lesson-place";
import { type FinishedLesson } from "@zoonk/core/schools/work/finish-lesson";
import { type GivenLessonRun } from "@zoonk/core/schools/work/start-lesson";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import {
  type AnswerExplanationOutcome,
  type LessonCheckOutcome,
  type LessonPlayerAdapters,
} from "@zoonk/player/lesson/lesson-player-types";

export type LessonEnd = { finished: FinishedLesson; next: { id: string; title: string } | null };

export type GivenPlace = {
  assignmentId: string;
  classSubjectId: string;
  courseId: string | null;
  learnerId: string;
  lessonId: string;
  version: number;
};

/** The route's own answers. Anything the screen can't use reads as not sent, which the player retries. */
type StartAnswer =
  | { clockId: string; run: GivenLessonRun; status: "started" }
  | { status: "notFound" };

type FinishAnswer = (LessonEnd & { status: "finished" }) | { status: "failed" | "incomplete" };

/**
 * What the shared player reads at a lesson's end. A school rewards nothing, so everything Zoonk would
 * celebrate is empty and its own end screen shows what was done.
 */
function toCompletion({ right, waiting, wrong }: FinishedLesson): LibraryLessonCompletion {
  return {
    brainPower: 0,
    ceremony: null,
    certificates: [],
    correctCount: right,
    energyDelta: 0,
    finishedChapter: null,
    incorrectCount: wrong + waiting,
    isFirstCompletion: true,
    onboardingMissions: null,
    planReveal: null,
    reached: { energy: null, level: null },
    seconds: 0,
    studyBlock: null,
    totalBrainPower: 0,
  };
}

/** The shared player on a school's own record: no guest is made, and nothing here leads to an account. */
export function createStudentAdapters({
  given: { assignmentId, classSubjectId, courseId, learnerId, lessonId, version },
  isAiOn,
  onEnd,
}: {
  given: GivenPlace;
  isAiOn: boolean;
  onEnd: (end: LessonEnd) => void;
}): LessonPlayerAdapters {
  const work = { id: "" };

  return {
    checkStep: async ({ answer, attemptId, durationMs, retryRound, runId, stepId, usedHelp }) =>
      (await postToApp<LessonCheckOutcome>({
        body: { answer, attemptId, durationMs, retryRound, stepId, usedHelp, workId: runId },
        path: "/api/student-lesson/answers",
      })) ?? { status: "failed" },
    completeLesson: async ({ runId, skippedWritingStepIds }) => {
      // Today and the subjects show what's left, so they're read again on the way back.
      const answer = await noteAppWrite(
        postToApp<FinishAnswer>({
          body: {
            classSubjectId,
            courseId,
            lessonId,
            skippedWritingStepIds,
            version,
            workId: runId,
          },
          path: "/api/student-lesson/finishes",
        }),
      );

      if (answer?.status !== "finished") {
        return { status: answer?.status ?? "failed" };
      }

      onEnd(answer);
      return { completion: toCompletion(answer.finished), status: "completed" };
    },
    ...(isAiOn && {
      explainAnswer: async ({ stepId }) =>
        (await postToApp<AnswerExplanationOutcome>({
          body: { stepId, workId: work.id },
          path: "/api/student-lesson/explanations",
        })) ?? { status: "failed" },
    }),
    startLesson: async () => {
      const answer = await noteAppWrite(
        postToApp<StartAnswer>({
          body: { assignmentId, lessonId, version },
          path: "/api/student-lesson/starts",
        }),
      );

      if (answer?.status !== "started") {
        return { reason: answer ? answer.status : "failed" };
      }

      const { clockId, run } = answer;
      work.id = run.runId;

      return {
        ...run,
        clockId,
        hyperdrive: { knownStepIds: [], streak: 0 },
        learnerId,
        reason: "started",
        saved: false,
      };
    },
    updateLessonClock: (input) =>
      postToApp<LessonClockOutcome>({
        body: input,
        keepalive: true,
        path: "/api/student-lesson/clocks",
      }),
    updateLessonPlace: ({ place, runId }) =>
      postToApp<LessonPlaceOutcome>({
        body: { lessonId, place, version, workId: runId },
        keepalive: true,
        path: "/api/student-lesson/places",
      }),
  };
}

export async function openNextLesson(input: {
  classSubjectId: string;
  courseId: string;
  lessonId: string;
}): Promise<string | null> {
  const opened = await postToApp<{ assignmentId: string | null }>({
    body: input,
    path: "/api/student-lesson/next",
  });

  return opened?.assignmentId ?? null;
}
