"use client";

import { Spinner } from "@zoonk/ui/components/spinner";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useExtracted } from "next-intl";
import { startTransition, useCallback, useState } from "react";
import { createOnDemandContent } from "../_components/on-demand-content";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { storyScreens } from "../session/story/load-story-screens";
import { getOnboardingMissionBeats } from "../session/story/onboarding-mission-beats";
import { type StoryBeat } from "../session/story/story-beats";
import { MissionDoneContext, type PlayMissionDone } from "./mission-done-context";

const Moment = createOnDemandContent(createOnDemand(() => import("./mission-done-screen")));

type Played = { beats: StoryBeat[]; onEnd?: () => void };

/**
 * Where a whole mission that an act with no end story finished plays (a setup answer, See plan, a
 * plan change, a saved lesson): one story screen in place of `children`, only from that write's
 * `finished`, then on to where the press was going. A read never plays it.
 */
export function MissionDoneProvider({
  buddy,
  children,
  soundsEnabled,
}: {
  buddy: LearnBuddy | null;
  children: React.ReactNode;
  soundsEnabled: boolean;
}) {
  const t = useExtracted();
  const [waiting, setWaiting] = useState<readonly Played[]>([]);
  const [played] = waiting;

  const play = useCallback<PlayMissionDone>((missions, onEnd) => {
    const beats = getOnboardingMissionBeats(missions);

    if (beats.length > 0) {
      void storyScreens.load();
      setWaiting((current) => [...current, { beats, onEnd }]);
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
          <Moment
            fallback={<Spinner aria-label={t("Loading")} className="m-auto" />}
            render={({ MissionDoneScreen }) => (
              <MissionDoneScreen
                beats={played.beats}
                buddy={buddy}
                end={end}
                soundsEnabled={soundsEnabled}
              />
            )}
          />
        </div>
      )}
    </MissionDoneContext>
  );
}
