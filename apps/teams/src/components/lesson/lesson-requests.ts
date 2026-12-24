import { type LibraryLessonCompletion } from "@zoonk/core/lesson-player/contract";
import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { type FinishedLesson } from "@zoonk/core/teams/lessons/finish-lesson";
import { type OwnRun } from "@zoonk/core/teams/lessons/own-run";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import {
  type LessonCheckOutcome,
  type LessonPlayerAdapters,
} from "@zoonk/player/lesson/lesson-player-types";

export type LessonAt = {
  company: string;
  givenId: string;
  learnerId: string;
  lessonId: string;
  round: number;
  version: number;
};

/** What the player reads at a lesson's end. Nothing here is scored or rewarded, so our own end shows instead. */
function toCompletion({ right, wrong }: FinishedLesson): LibraryLessonCompletion {
  return {
    brainPower: 0,
    ceremony: null,
    certificates: [],
    correctCount: right,
    energyDelta: 0,
    finishedChapter: null,
    incorrectCount: wrong,
    isFirstCompletion: true,
    onboardingMissions: null,
    planReveal: null,
    reached: { energy: null, level: null },
    seconds: 0,
    studyBlock: null,
    totalBrainPower: 0,
  };
}

/** Null when it didn't get through, so it's sent again. */
function post<Data>({
  company,
  input,
  isLeaving = false,
  path,
}: {
  company: string;
  input: object;
  /** Sent as the page goes, so it has to outlive it. */
  isLeaving?: boolean;
  path: "answers" | "clocks" | "finishes" | "helped" | "opens" | "places";
}) {
  return postToApp<TeamsAnswer<Data>>({
    body: { company, input },
    keepalive: isLeaving,
    path: `/api/lesson/${path}`,
  });
}

/**
 * Answers and places the device couldn't send wait under this name, so one round's never show in the next, nor
 * in somebody's own lesson on zoonk.com.
 */
function getDeviceName({ givenId, learnerId, round }: LessonAt): string {
  return `${learnerId}:${givenId}:${round}`;
}

/** The shared player, saving to what a company gave. */
export function createLessonAdapters({
  at,
  onEnd,
}: {
  at: LessonAt;
  onEnd: (finished: FinishedLesson) => void;
}): LessonPlayerAdapters {
  const { company, givenId, lessonId, round, version } = at;
  const inGiven = { givenId, lessonId, version };
  const last: { place?: LessonPlace } = {};

  return {
    checkStep: async ({ answer, attemptId, retryRound, stepId }) => {
      const sent = await post<{ outcome: LessonCheckOutcome | { status: "invalid" } }>({
        company,
        input: { ...inGiven, answer, attemptId, retryRound, round, stepId },
        path: "answers",
      });

      if (!sent || sent.status === "unauthorized") {
        return { status: "failed" };
      }

      return sent.status === "ready" && sent.data.outcome.status === "checked"
        ? sent.data.outcome
        : { status: "refused" };
    },
    completeLesson: async ({ skippedWritingStepIds }) => {
      const sent = await post<{ finished: FinishedLesson | null }>({
        company,
        input: { ...inGiven, place: last.place, round, skippedWritingStepIds },
        path: "finishes",
      });

      if (sent?.status !== "ready") {
        return { status: "failed" };
      }

      const { finished } = sent.data;

      if (!finished) {
        return { status: "incomplete" };
      }

      onEnd(finished);
      return { completion: toCompletion(finished), status: "completed" };
    },
    startLesson: async () => {
      const sent = await post<{ run: OwnRun | null }>({ company, input: inGiven, path: "opens" });

      if (sent?.status !== "ready") {
        return { reason: !sent || sent.status === "unauthorized" ? "failed" : "notFound" };
      }

      const { run } = sent.data;

      return {
        answers: run?.answers ?? [],
        clockId: crypto.randomUUID(),
        hyperdrive: { knownStepIds: [], streak: 0 },
        learnerId: getDeviceName(at),
        optionalStepIds: run?.optionalStepIds,
        place: run?.place,
        reason: "started",
        replay: run?.replay ?? false,
        runId: givenId,
        saved: false,
        startedAt: run?.startedAt ?? new Date().toISOString(),
      };
    },
    updateLessonClock: async ({ state }) => {
      const sent = await post<{ status: "ignored" | "updated" }>({
        company,
        input: { givenId, lessonId, state },
        isLeaving: true,
        path: "clocks",
      });

      return sent && (sent.status === "ready" ? sent.data : { status: "notFound" });
    },
    updateLessonPlace: async ({ place }) => {
      last.place = place;

      const sent = await post<{ status: "ignored" | "updated" }>({
        company,
        input: { ...inGiven, place, round },
        isLeaving: true,
        path: "places",
      });

      return sent && (sent.status === "ready" ? sent.data : { status: "notFound" });
    },
  };
}

/** Whether it reached us. It's one tap, so nobody waits for it. */
export async function sayItHelped({
  company,
  ...input
}: {
  company: string;
  givenId: string;
  helped: boolean;
  words?: string;
}): Promise<boolean> {
  const sent = await post<{ helped: boolean }>({ company, input, path: "helped" });
  return sent?.status === "ready";
}
