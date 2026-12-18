"use client";

import { type OnboardingMissionKey } from "@zoonk/core/onboarding-missions/catalog";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { useExtracted } from "next-intl";
import { StageLabel, StageObject, StageTitle } from "../../_components/stage";
import { Surface } from "../../_components/surface";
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
          className="size-[min(60cqw,13rem)] lg:size-72 [@media(height<36em)]:size-32"
          gapDegrees={9}
          missions={{ done: beat.steps, total: beat.steps }}
          moment={false}
          strokeWidth={1.3}
        >
          <BuddyArt
            buddy={buddy}
            className="[--buddy-height:min(45cqw,10rem)] lg:[--buddy-height:--spacing(56)] [@media(height<36em)]:[--buddy-height:--spacing(24)]"
            expression="happy"
            fit="ink"
            reaction={arrives ? { act: "cheer", delayMs: BEAT_MS } : undefined}
          />
        </MissionsRing>
      </StageObject>
      <StageTitle>{missionName(beat.mission)}</StageTitle>
      <div className="row-start-5 flex w-full flex-col items-center gap-8 self-start [@media(height<36em)]:gap-4">
        <StageLabel className="self-center">{t("Mission done")}</StageLabel>
        {beat.next && (
          <Surface className="flex w-full max-w-sm items-center gap-3 p-4 text-start">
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
            <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
              {t("{count, plural, one {# step} other {# steps}}", { count: beat.next.steps })}
            </span>
          </Surface>
        )}
      </div>
    </>
  );
}
