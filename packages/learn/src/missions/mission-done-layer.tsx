"use client";

import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type ComponentProps, createContext, use, useState } from "react";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useLearnAnalytics } from "../learn-context";
import { Story } from "../session/story/story";
import { getOnboardingMissionBeats } from "../session/story/story-beats";

type Track = ComponentProps<typeof Story>["track"];

type Played = { missions: OnboardingMissionsView; onEnd: () => void };

/**
 * A whole mission an act with no end story finished (an answer, See plan, a new goal): one story
 * screen over the page, played only from that write's `finished`, then on to where the press was
 * going. A read never plays it.
 */
export function useMissionDoneLayer({
  buddy,
  exitHref,
  track,
}: {
  buddy: LearnBuddy | null;
  exitHref: string;
  track: Track;
}) {
  const [played, setPlayed] = useState<Played | null>(null);

  /** Plays the moment when the write finished a mission, then `onEnd`; else `onEnd` at once. */
  const play = (missions: OnboardingMissionsView | null | undefined, onEnd: () => void) => {
    if (missions && getOnboardingMissionBeats(missions).length > 0) {
      setPlayed({ missions, onEnd });
      return;
    }

    onEnd();
  };

  const layer = played && (
    <div className="bg-background fixed inset-0 z-50 flex flex-col" data-slot="mission-done">
      <Story
        beats={getOnboardingMissionBeats(played.missions)}
        exitHref={exitHref}
        facts={{ buddy, goalId: null, testedOut: false }}
        live
        onDone={() => {
          setPlayed(null);
          played.onEnd();
          return Promise.resolve(true);
        }}
        track={track}
      />
    </div>
  );

  return { layer, play };
}

type PlayMissionDone = ReturnType<typeof useMissionDoneLayer>["play"];

const MissionDoneContext = createContext<PlayMissionDone | null>(null);

/** Where an act's finished mission plays: a flow's screens, Today. */
export function MissionDoneProvider({
  buddy,
  children,
  exitHref,
}: {
  buddy: LearnBuddy | null;
  children: React.ReactNode;
  exitHref: string;
}) {
  const { track } = useLearnAnalytics();
  const { layer, play } = useMissionDoneLayer({ buddy, exitHref, track });

  return (
    <MissionDoneContext value={play}>
      {children}
      {layer}
    </MissionDoneContext>
  );
}

/** Plays a write's finished mission, then goes on; outside a provider it only goes on. */
export function usePlayMissionDone(): PlayMissionDone {
  return use(MissionDoneContext) ?? ((_missions, onEnd) => onEnd());
}
