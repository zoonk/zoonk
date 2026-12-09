"use client";

import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { type MissionLinks, type MissionStop } from "@zoonk/learn/missions/mission-links";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useCallback, useMemo } from "react";
import { openStudyBlockAction, saveMissionDayAction } from "./study-session-actions";
import { answerHere, openingHere } from "./tap-answer";
import { useGoToStudyDestination } from "./use-study-navigation";

/**
 * Opens one of today's blocks from a link in a buddy's answer. Resolves like
 * `useGoToStudyDestination`, except that `changed`, a block that isn't free to start anymore, is
 * left to the caller.
 */
export function useOpenMissionBlock() {
  const router = useRouter();
  const go = useGoToStudyDestination();

  return useCallback(
    async (blockId: string): Promise<boolean | "changed"> => {
      const here = openingHere();

      const opened = await answerHere(
        noteAppWrite(
          openStudyBlockAction({
            target: { blockId, kind: "mission" },
            timeZone: getLocalTimeZone(),
          }),
        ),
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

      return opened.answer.kind === "changed" ? "changed" : go(opened.answer, { here });
    },
    [go, router],
  );
}

export function useMissionLinks({
  goalId,
  openStop,
}: {
  goalId: string;
  openStop: (stop: MissionStop) => Promise<boolean>;
}): MissionLinks {
  return useMemo(
    () => ({
      hrefs: {
        areaPractice: (areaId) => `/content/chapters/${areaId}`,
        buddy: "/buddy",
        call: (chapterId) => `/content/units/${chapterId}`,
        mockChooser: "/mock/new",
        pronunciation: `/pronunciation?goal=${goalId}`,
      },
      // Fired with the tap, never awaited: the page opens at once (see `saveMissionDayAction`).
      openPage: () => {
        saveMissionDayAction({ goalId, timeZone: getLocalTimeZone() }).catch(() => null);
      },
      openStop,
    }),
    [goalId, openStop],
  );
}
