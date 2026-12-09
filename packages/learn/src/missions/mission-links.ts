"use client";

import { type DayBlockRef } from "@zoonk/core/sessions/day-block";
import { type goalMissionSchema } from "@zoonk/core/sessions/mission-contract";
import { type DayMission, type Mission } from "@zoonk/core/sessions/missions";
import { safeAsync } from "@zoonk/utils/error";
import { useState, useTransition } from "react";
import { type BuddyToday } from "../buddies/buddy-status-view";

export type GoalMission = ReturnType<typeof goalMissionSchema.parse>;

export type MissionView = Mission | DayMission | GoalMission;

export type MissionsDay = Pick<BuddyToday, "fullMeal"> & { missions: readonly MissionView[] };

type MissionOpens = NonNullable<MissionView["opens"]>;

/** Where a mission done in a goal's path starts: one of the set's stops, or the day's review. */
export type MissionStop = Omit<Extract<MissionOpens, { kind: "stop" }>, "kind">;

/**
 * `openBlock`, `openStep` and `openStop` resolve to false when they couldn't open, and true otherwise, also when
 * the learner left before the answer: a tap they left has nothing to report. Opening never starts AI
 * work.
 */
export type MissionLinks = {
  askBuddy?: () => void;
  hrefs: {
    areaPractice: (areaId: string) => string;
    buddy: string;
    call: (chapterId: string) => string;
    mockChooser: string;
    pronunciation: string;
  };
  openBlock?: (blockId: string) => Promise<boolean>;
  /**
   * Runs on the learner's tap, never on a render, hover or prefetch, so the host can save the day.
   */
  openPage?: () => void;
  openStep?: (ref: DayBlockRef) => Promise<boolean>;
  openStop?: (stop: MissionStop) => Promise<boolean>;
};

type MissionOpen =
  | { href: string; onOpen?: () => void }
  | { failed: boolean; open: () => void; pending: boolean };

function getStudyOpen({
  links: { openBlock, openStep, openStop },
  opens,
}: {
  links: MissionLinks;
  opens: Extract<MissionOpens, { kind: "block" | "stop" }>;
}): (() => Promise<boolean>) | null {
  if (opens.kind === "stop") {
    const { goalId, setId, stopKey } = opens;
    return openStop ? () => openStop({ goalId, setId, stopKey }) : null;
  }

  if ("blockId" in opens) {
    return openBlock ? () => openBlock(opens.blockId) : null;
  }

  return openStep ? () => openStep(opens.ref) : null;
}

export function useMissionOpen({
  links,
  opens,
}: {
  links: MissionLinks;
  opens: MissionOpens | undefined;
}): MissionOpen | null {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const { askBuddy, hrefs } = links;
  const page = (href: string) => ({ href, onOpen: links.openPage });

  if (!opens) {
    return null;
  }

  switch (opens.kind) {
    case "block":
    case "stop": {
      const open = getStudyOpen({ links, opens });

      return open
        ? {
            failed,
            open: () => {
              setFailed(false);

              startTransition(async () => {
                const { data: opened } = await safeAsync(open);
                setFailed(!opened);
              });
            },
            pending,
          }
        : null;
    }
    case "buddy":
      return askBuddy ? { failed: false, open: askBuddy, pending: false } : page(hrefs.buddy);
    case "areaPractice":
      return page(hrefs.areaPractice(opens.areaId));
    case "call":
      return page(hrefs.call(opens.chapterId));
    case "mockChooser":
      return page(hrefs.mockChooser);
    case "pronunciation":
      return page(hrefs.pronunciation);
    default:
      return opens satisfies never;
  }
}
