"use client";

import { type OnboardingMissionKey } from "@zoonk/core/onboarding-missions/catalog";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { useExtracted } from "next-intl";
import { StageLabel, StageObject, StageTitle } from "../../_components/stage";
import { BuddyArt } from "../../buddies/buddy-art";
import { MissionsRing } from "../../buddies/missions-ring";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { useMissionName } from "../../missions/onboarding-mission-words";

export type OnboardingMissionFacts = {
  mission: OnboardingMissionKey;
  next: { mission: OnboardingMissionKey; steps: number } | null;
  /** The finished mission's steps, its ring's arcs. */
  steps: number;
};

/**
 * A whole onboarding mission finished: its ring from Today's row, closed in violet with the buddy
 * cheering inside it, its name, and the mission that follows. A beat, never a burst.
 */
export function OnboardingMissionScreen({
  arrives,
  beat,
  buddy,
}: {
  arrives: boolean;
  beat: OnboardingMissionFacts;
  buddy: LearnBuddy | null;
}) {
  const t = useExtracted();
  const missionName = useMissionName();

  return (
    <>
      <StageObject>
        <MissionsRing
          className="size-[min(60cqw,14rem)]"
          missions={{ done: beat.steps, total: beat.steps }}
          moment={false}
          strokeWidth={1.5}
        >
          <BuddyArt
            buddy={buddy}
            className="h-[55%]"
            expression="happy"
            fit="ink"
            reaction={arrives ? { act: "cheer", delayMs: BEAT_MS } : undefined}
          />
        </MissionsRing>
      </StageObject>
      <StageTitle>{missionName(beat.mission)}</StageTitle>
      <StageLabel>{t("Mission done")}</StageLabel>
      {beat.next && (
        <span className="border-border mt-6 flex w-full max-w-sm items-center gap-3 rounded-xl border p-3 text-start">
          <MissionsRing
            className="size-8 shrink-0"
            missions={{ done: 0, total: beat.next.steps }}
            moment={false}
          >
            <BuddyArt buddy={buddy} className="size-5" view="face" />
          </MissionsRing>
          <span className="min-w-0 flex-1 text-sm font-semibold">
            {t("Next: {mission}", { mission: missionName(beat.next.mission) })}
          </span>
          <span className="text-muted-foreground font-mono text-xs tabular-nums">
            {t("{count, plural, one {# step} other {# steps}}", { count: beat.next.steps })}
          </span>
        </span>
      )}
    </>
  );
}
