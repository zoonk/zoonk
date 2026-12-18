"use client";

import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { startTransition, useCallback, useState } from "react";
import { TaskClose } from "../_components/task-close";
import { TaskHeader, TaskHeaderBar, TaskHeaderSide } from "../_components/task-header";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useLearnAnalytics, useLearnRoutes } from "../learn-context";
import { Story } from "../session/story/story";
import { getOnboardingMissionBeats } from "../session/story/story-beats";
import { MissionDoneContext, type PlayMissionDone } from "./mission-done-context";

type Played = { missions: OnboardingMissionsView; onEnd?: () => void };

/**
 * Where a whole mission that an act with no end story finished plays (a setup answer, See plan, a
 * plan change, a saved lesson): one story screen in place of `children`, only from that write's
 * `finished`, then on to where the press was going. A read never plays it.
 */
export function MissionDoneProvider({
  buddy,
  children,
}: {
  buddy: LearnBuddy | null;
  children: React.ReactNode;
}) {
  const { track } = useLearnAnalytics();
  const { today } = useLearnRoutes();
  const [waiting, setWaiting] = useState<readonly Played[]>([]);
  const [played] = waiting;
  const beats = getOnboardingMissionBeats(played?.missions);

  // One function for the page's life: a lesson's adapters, which keep its session, depend on it.
  const play = useCallback<PlayMissionDone>((missions, onEnd) => {
    if (missions && getOnboardingMissionBeats(missions).length > 0) {
      setWaiting((current) => [...current, { missions, onEnd }]);
      return;
    }

    onEnd?.();
  }, []);

  // With where it goes on to, so the pressed screen never shows again in between.
  const end = () =>
    startTransition(() => {
      setWaiting((current) => current.slice(1));
      played?.onEnd?.();
    });

  return (
    <MissionDoneContext value={play}>
      {/* Not drawn under the moment, so no key or focus reaches the screen that was pressed. */}
      <div className={played ? "hidden" : "contents"}>{children}</div>

      {played && (
        <div className="bg-background fixed inset-0 z-50 flex flex-col" data-slot="mission-done">
          <TaskHeader>
            <TaskHeaderBar>
              <TaskHeaderSide align="start">
                <TaskClose onPress={end} />
              </TaskHeaderSide>
            </TaskHeaderBar>
          </TaskHeader>

          <Story
            beats={beats}
            exitHref={today}
            facts={{ buddy, goalId: null, testedOut: false }}
            headless
            key={beats[0]?.id}
            live
            onDone={() => {
              end();
              return Promise.resolve(true);
            }}
            track={track}
          />
        </div>
      )}
    </MissionDoneContext>
  );
}
