"use client";

import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { createContext, use, useCallback, useRef } from "react";

type SentMissions = OnboardingMissionsView | null | undefined;

/** Plays the moment when the write finished a mission, then `onEnd`; else `onEnd` at once. */
export type PlayMissionDone = (missions: SentMissions, onEnd?: () => void) => void;

export const MissionDoneContext = createContext<PlayMissionDone | null>(null);

const onlyGoOn: PlayMissionDone = (_missions, onEnd) => onEnd?.();

/** Plays a write's finished mission, then goes on; outside a provider it only goes on. */
export function usePlayMissionDone(): PlayMissionDone {
  return use(MissionDoneContext) ?? onlyGoOn;
}

type Reply =
  | { onboardingMissions?: OnboardingMissionsView | null }
  | { generationId: string; onboardingMissions?: undefined }
  | { onboardingMissions?: undefined; status: string }
  | null;

/** Plays what a write's reply finished over the screen it stays on, and hands the reply back. */
export function useHearMissions() {
  const play = usePlayMissionDone();

  return useCallback(
    async <Sent extends Reply>(sent: Promise<Sent>): Promise<Sent> => {
      const reply = await sent;
      play(reply?.onboardingMissions);
      return reply;
    },
    [play],
  );
}

/**
 * For a test whose result is a page of its own with a plain way on: what its finish earned is held
 * while the result shows, then plays before whichever way on is pressed. False when that failed.
 */
export function useHeldMissions() {
  const play = usePlayMissionDone();
  const held = useRef<SentMissions>(null);

  return {
    goOn: (go: () => Promise<boolean>) =>
      new Promise<boolean>((resolve) => {
        const missions = held.current;
        held.current = null;
        play(missions, () => resolve(go().catch(() => false)));
      }),
    hold: (missions: SentMissions) => {
      held.current = missions;
    },
  };
}
