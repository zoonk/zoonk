"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { startWritingFromBrowser } from "@/lib/essays/writing-requests";
import { handOverWritingStart } from "@/lib/essays/writing-start-handoff";
import { STUDY_SESSION_PARAM } from "@/lib/lessons/lesson-player-params";
import { LESSON_GENERATION_PARAM } from "@/lib/lessons/lesson-writing-href";
import { type StudyBlockOpening } from "@zoonk/core/sessions/block-opening-contract";
import { type GoalNext } from "@zoonk/core/stops/goal-next-contract";
import { type LessonLimit } from "@zoonk/learn/_components/help-limit-notice";
import { getUpNext } from "@zoonk/learn/session/set-stops";
import { useCallback } from "react";
import { LESSON_LIMIT_PARAM, toLessonLimitParam } from "./lesson-limit-param";
import { SESSION_BLOCK_PARAM } from "./session-block-param";
import { SESSION_GOAL_PARAM } from "./session-goal-param";
import {
  SESSION_STOP_PARAM,
  SESSION_STORY_PARAM,
  SESSION_WRITING_PARAM,
  type StopWait,
} from "./session-stop-param";
import { answerHere } from "./tap-answer";

export const SESSION_PATH = "/session";

type SessionScreen = {
  blockId?: string;
  generationId?: string;
  goalId?: string;
  limit: LessonLimit | null;
  reason?: "setAside";
  sessionId?: string;
  stopKey?: string;
  storyId?: string;
  wait?: StopWait;
};

export function getSessionHref({
  blockId,
  generationId,
  goalId,
  limit,
  reason,
  sessionId,
  stopKey,
  storyId,
  wait,
}: SessionScreen) {
  const params = new URLSearchParams(
    [
      [SESSION_GOAL_PARAM, goalId],
      [SESSION_STOP_PARAM, stopKey],
      [STUDY_SESSION_PARAM, sessionId],
      [SESSION_BLOCK_PARAM, blockId],
      [LESSON_LIMIT_PARAM, limit ? toLessonLimitParam(limit) : undefined],
      [SESSION_WRITING_PARAM, reason ?? wait],
      [LESSON_GENERATION_PARAM, generationId],
      [SESSION_STORY_PARAM, storyId],
    ].filter((entry): entry is [string, string] => entry[1] !== undefined),
  );

  const query = params.toString();
  return query ? (`${SESSION_PATH}?${query}` as const) : SESSION_PATH;
}

function getCurrentLocation(): string {
  const { pathname, search } = globalThis.location;
  const [, first = "", ...rest] = pathname.split("/");
  const localized = routing.locales.some((locale) => locale === first);

  return (localized ? `/${rest.join("/")}` : pathname) + search;
}

/** Within the session's screen one stop replaces the other, so Back still leads where it was opened. */
export function useOpenSession() {
  const router = useRouter();
  const pathname = usePathname();

  return useCallback(
    (screen: SessionScreen) => {
      const href = getSessionHref(screen);

      if (pathname !== SESSION_PATH) {
        router.push(href);
      } else if (href === getCurrentLocation()) {
        router.refresh();
      } else {
        router.replace(href);
      }
    },
    [pathname, router],
  );
}

/**
 * Opens the screen that plays a started block. Resolves to false when it couldn't open, and true
 * otherwise, also when the learner left before the answer: a tap they left has nothing to report.
 */
export function useGoToStudyDestination() {
  const router = useRouter();
  const openSession = useOpenSession();

  return useCallback(
    async (
      destination: StudyBlockOpening | null,
      { here }: { here: () => Promise<boolean> },
    ): Promise<boolean> => {
      if (!(await here())) {
        return true;
      }

      if (!destination) {
        return false;
      }

      switch (destination.kind) {
        case "lesson":
        case "unwrittenLesson":
          router.push(
            `/learn/${destination.lessonId}?${STUDY_SESSION_PARAM}=${destination.sessionId}`,
          );

          return true;
        case "challenge":
          router.push(
            `/challenge/${destination.planItemId}?session=${destination.sessionId}&block=${destination.blockId}`,
          );

          return true;
        case "checkpoint":
          router.push(`/checkpoint/${destination.blockId}?session=${destination.sessionId}`);
          return true;
        case "mock":
          router.push(`/mock/${destination.blockId}?session=${destination.sessionId}`);
          return true;
        case "mistakesPractice":
          router.push(`/mistakes/practice?blockId=${destination.blockId}`);
          return true;
        case "pattern":
          router.push(
            `/pattern/${destination.patternId}?session=${destination.sessionId}&block=${destination.blockId}`,
          );

          return true;
        case "essay": {
          // Opening a written question is its start: the tap admits the grading or starts the question's writing.
          const { blockId } = destination;
          const started = await answerHere(startWritingFromBrowser({ blockId }), here);

          if (typeof started === "string") {
            return started === "left";
          }

          router.push(
            started.answer === "notWriting"
              ? `/essay/${blockId}`
              : handOverWritingStart({ answer: started.answer, blockId }),
          );

          return true;
        }
        case "session":
          openSession({
            blockId: destination.blockId ?? undefined,
            limit: null,
            sessionId: destination.sessionId,
          });

          return true;
        case "changed":
        case "today":
          router.push("/today");
          return true;
        default:
          return destination satisfies never;
      }
    },
    [openSession, router],
  );
}

/**
 * Where a finished task goes on when Up next isn't its last screen: the goal's next stop, or Today
 * when nothing is next yet, the goal is finished, or the task belongs to no goal.
 */
export function useContinueStudy() {
  const router = useRouter();

  return useCallback(
    (moment?: { goalId: string | null; goalNext?: GoalNext } | null): Promise<boolean> => {
      const next = moment?.goalNext;

      router.push(
        moment?.goalId && next && getUpNext(next)
          ? getSessionHref({ goalId: moment.goalId, limit: null })
          : "/today",
      );

      return Promise.resolve(true);
    },
    [router],
  );
}
