"use client";

import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { type GoalNext } from "@zoonk/core/sets/set-contract";
import { type MissionLinks, type MissionStop } from "@zoonk/learn/missions/mission-links";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useCallback, useMemo } from "react";
import { openBlockStopAction } from "./study-session-actions";
import { answerHere, openingHere } from "./tap-answer";
import { useGoToStudyDestination, useOpenSession } from "./use-study-navigation";

/**
 * Opens the stop that holds a block, from a link in a buddy's answer. Resolves like
 * `useGoToStudyDestination`.
 */
export function useOpenMissionBlock() {
  const router = useRouter();
  const go = useGoToStudyDestination();

  return useCallback(
    async (blockId: string): Promise<boolean> => {
      const here = openingHere();

      const opened = await answerHere(
        noteAppWrite(openBlockStopAction({ blockId, timeZone: getLocalTimeZone() })),
        here,
      );

      if (typeof opened === "string") {
        return opened === "left";
      }

      // Only an answer with nothing to open reads the page again: Next turns a refresh that can't
      // reach the server into a full page load, which offline lands on the browser's error page.
      if (!opened.answer) {
        router.refresh();
        return false;
      }

      return go(opened.answer, { here });
    },
    [go, router],
  );
}

export function useMissionLinks({
  goalId,
  next,
  openStop,
}: {
  goalId: string;
  next: GoalNext;
  openStop: (stop: MissionStop) => Promise<boolean>;
}): MissionLinks {
  const session = useOpenSession();

  return useMemo(
    () => ({
      hrefs: {
        areaPractice: (areaId) => `/content/chapters/${areaId}`,
        buddy: "/buddy",
        call: (chapterId) => `/content/units/${chapterId}`,
        mockChooser: "/mock/new",
        pronunciation: `/pronunciation?goal=${goalId}`,
      },
      openStop: (stop: MissionStop) => {
        if (
          next.status === "set" &&
          next.set.stops.some(
            (row) => row.key === stop.stopKey && row.kind === "mock" && row.status === "todo",
          )
        ) {
          session({ goalId, limit: null, stopKey: stop.stopKey });
          return Promise.resolve(true);
        }

        return openStop(stop);
      },
    }),
    [goalId, next, openStop, session],
  );
}
