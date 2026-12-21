"use client";

import { type goalMissionSchema } from "@zoonk/core/sessions/mission-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useState, useTransition } from "react";
import { type OnboardingMissionLinks } from "./onboarding-mission-links";

export type GoalMission = ReturnType<typeof goalMissionSchema.parse>;

type MissionOpens = NonNullable<GoalMission["opens"]>;

/** Where a mission done in a goal's path starts: one of the block's stops, or the day's review. */
export type MissionStop = Omit<Extract<MissionOpens, { kind: "stop" }>, "kind">;

/**
 * `openStop` resolves to false when it couldn't open, and true otherwise, also when the learner left
 * before the answer: a tap they left has nothing to report.
 */
export type MissionLinks = {
  askBuddy?: () => void;
  hrefs: {
    areaPractice: (areaId: string) => string;
    buddy: string;
    call: (chapterId: string) => string;
    mistakePractice: string;
    mockChooser: string;
    pronunciation: string;
  };
  /**
   * Runs on the learner's tap, never on a render, hover or prefetch, so the host can save the day.
   */
  openPage?: () => void;
  openStop: (stop: MissionStop) => Promise<boolean>;
  /** The onboarding missions' own targets and skips, where a host shows them. */
  onboarding?: OnboardingMissionLinks;
};

type MissionOpen =
  | { href: string; onOpen?: () => void }
  | { failed: boolean; open: () => void; pending: boolean };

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
    case "stop": {
      const { goalId, stopKey } = opens;

      return {
        failed,
        open: () => {
          setFailed(false);

          startTransition(async () => {
            const { data: opened } = await safeAsync(() => links.openStop({ goalId, stopKey }));

            setFailed(!opened);
          });
        },
        pending,
      };
    }
    case "buddy":
      return askBuddy ? { failed: false, open: askBuddy, pending: false } : page(hrefs.buddy);
    case "areaPractice":
      return page(hrefs.areaPractice(opens.areaId));
    case "call":
      return page(hrefs.call(opens.chapterId));
    case "mistakePractice":
      return page(hrefs.mistakePractice);
    case "mockChooser":
      return page(hrefs.mockChooser);
    case "pronunciation":
      return page(hrefs.pronunciation);
    default:
      return opens satisfies never;
  }
}
