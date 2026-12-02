"use client";

import { type Mission } from "@zoonk/core/sessions/missions";
import { BEAT_MS, STAGGER_MS } from "@zoonk/ui/lib/motion";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, ChevronRightIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { Readout } from "../../_components/finish-readout";
import { StageLabel, StageObject, StageReadouts, StageTitle } from "../../_components/stage";
import { BrainPowerCount } from "../../_components/stage-readouts";
import { BuddyArt } from "../../buddies/buddy-art";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { useMissionName } from "../../missions/mission-copy";
import { MissionMark } from "../../missions/mission-mark";
import { type StoryBeat, isEveryMissionDone } from "./story-beats";
import { StageBurst } from "./story-burst";

type MissionsFacts = Extract<StoryBeat, { kind: "missions" }>;

/** More missions than this share a phone's row at the smaller size. */
const ROOMY_MISSIONS = 3;

const DISC_SIZE = {
  roomy: "size-16 [&_svg]:size-7 [@media(width<20em)]:size-12",
  tight: "size-11 [&_svg]:size-5",
} as const;

const NEW_HALO = "shadow-[0_0_0_8px_color-mix(in_oklab,var(--brain)_22%,transparent)]";

function MissionDisc({
  arrives,
  buddy,
  delayMs,
  isNew,
  mission,
  size,
}: {
  arrives: boolean;
  buddy: LearnBuddy | null;
  delayMs: number;
  isNew: boolean;
  mission: Mission;
  size: keyof typeof DISC_SIZE;
}) {
  const done = mission.status === "done";

  return (
    <li
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full",
        DISC_SIZE[size],
        done
          ? "bg-brain text-background"
          : "text-brain-text ring-brain/40 ring-2 ring-inset **:data-[slot=kind-mark]:text-current",
        done && isNew && NEW_HALO,
        done && isNew && arrives && "animate-settle",
      )}
      data-new={isNew || undefined}
      data-slot="story-mission"
      data-state={done ? "done" : "todo"}
      style={done && isNew && arrives ? { animationDelay: `${delayMs}ms` } : undefined}
    >
      {done ? (
        <CheckIcon aria-hidden="true" />
      ) : (
        <MissionMark buddy={buddy} done={false} kind={mission.kind} />
      )}
    </li>
  );
}

function MissionDiscs({
  arrives,
  beat,
  buddy,
  className,
}: {
  arrives: boolean;
  beat: MissionsFacts;
  buddy: LearnBuddy | null;
  className?: string;
}) {
  const size = beat.offered.length > ROOMY_MISSIONS ? "tight" : "roomy";

  return (
    <ul aria-hidden="true" className={cn("flex items-center gap-3", className)}>
      {beat.offered.map((mission, index) => (
        <MissionDisc
          arrives={arrives}
          buddy={buddy}
          delayMs={index * STAGGER_MS}
          isNew={beat.completed.includes(mission.kind)}
          key={mission.kind}
          mission={mission}
          size={size}
        />
      ))}
    </ul>
  );
}

/** The day's bonus, outlined until every mission is done. */
function BonusBox({ amount }: { amount: number }) {
  const format = useFormatter();

  return (
    <span
      className="text-brain-text ring-brain/40 text-readout flex h-16 items-center justify-center rounded-2xl px-3 text-xl ring-2 ring-inset [@media(width<20em)]:h-12 [@media(width<20em)]:text-base"
      data-slot="story-missions-bonus"
    >
      {`+${format.number(amount)}`}
    </span>
  );
}

function useMissionsLabel(buddy: LearnBuddy | null) {
  const format = useFormatter();
  const name = useMissionName(buddy);

  return (beat: MissionsFacts): string =>
    format.list(
      beat.offered
        .filter((mission) => beat.completed.includes(mission.kind))
        .map((mission) => name(mission)),
      { type: "conjunction" },
    );
}

function EveryMissionDone({
  arrives,
  beat,
  buddy,
}: {
  arrives: boolean;
  beat: MissionsFacts;
  buddy: LearnBuddy | null;
}) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <>
      <StageObject className="flex-col items-center justify-end gap-4">
        <BuddyArt
          buddy={buddy}
          className="[--buddy-height:--spacing(40)] lg:[--buddy-height:--spacing(52)] [@media(height<36em)]:[--buddy-height:--spacing(20)]"
          expression="cheer"
          fit="ink"
          reaction={arrives ? { act: "cheer", delayMs: BEAT_MS } : undefined}
          studiedToday
        />
        <MissionDiscs arrives={arrives} beat={beat} buddy={buddy} className="[&>li]:size-11" />
        <StageBurst />
      </StageObject>
      <StageTitle>{t("Today's missions done")}</StageTitle>
      <StageReadouts>
        <Readout label={t("Brain Power")} size="stage">
          {arrives ? (
            <BrainPowerCount delayMs={2 * BEAT_MS} points={beat.bonus.amount} />
          ) : (
            <span className="text-brain-text">{`+${format.number(beat.bonus.amount)}`}</span>
          )}
        </Readout>
      </StageReadouts>
    </>
  );
}

/**
 * What a task did to the day's missions: the ones offered as discs with the new one landing and
 * the bonus outlined, or, when it finished the last one, the buddy over full discs with the bonus.
 */
export function MissionsBeat({
  arrives,
  beat,
  buddy,
}: {
  arrives: boolean;
  beat: MissionsFacts;
  buddy: LearnBuddy | null;
}) {
  const t = useExtracted();
  const label = useMissionsLabel(buddy);
  const landed = beat.completed.length;

  if (isEveryMissionDone(beat)) {
    return <EveryMissionDone arrives={arrives} beat={beat} buddy={buddy} />;
  }

  return (
    <>
      <StageObject className="items-center pb-0">
        <div className="flex max-w-full flex-wrap items-center justify-center gap-3">
          <MissionDiscs arrives={arrives} beat={beat} buddy={buddy} />
          {beat.bonus.amount > 0 && (
            <>
              <ChevronRightIcon aria-hidden="true" className="text-brain/60 size-5 shrink-0" />
              <BonusBox amount={beat.bonus.amount} />
            </>
          )}
        </div>
      </StageObject>
      <StageTitle>
        {t("{count, plural, one {Mission done} other {# missions done}}", { count: landed })}
      </StageTitle>
      <StageLabel>{label(beat)}</StageLabel>
    </>
  );
}
