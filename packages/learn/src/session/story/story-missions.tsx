"use client";

import { type Mission } from "@zoonk/core/sessions/missions";
import { STAGGER_MS } from "@zoonk/ui/lib/motion";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { StageLabel, StageObject, StageTitle } from "../../_components/stage";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { useMissionName } from "../../missions/mission-copy";
import { MissionMark } from "../../missions/mission-mark";
import { type StoryBeat } from "./story-beats";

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
        done ? "bg-brain text-background" : "ring-brain/40 ring-2 ring-inset",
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
}: {
  arrives: boolean;
  beat: MissionsFacts;
  buddy: LearnBuddy | null;
}) {
  const size = beat.offered.length > ROOMY_MISSIONS ? "tight" : "roomy";

  return (
    <ul aria-hidden="true" className="flex max-w-full flex-wrap items-center justify-center gap-3">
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

function useDoneNames(buddy: LearnBuddy | null) {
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

/**
 * The mission a task completed, landing among the ones the day offers. A mission's name is an order
 * ("Do a new lesson"), so the title says it's done.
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
  const doneNames = useDoneNames(buddy);

  return (
    <>
      <StageObject className="items-center pb-0">
        <MissionDiscs arrives={arrives} beat={beat} buddy={buddy} />
      </StageObject>
      <StageTitle>
        {t("{count, plural, one {Mission done} other {# missions done}}", {
          count: beat.completed.length,
        })}
      </StageTitle>
      <StageLabel>{doneNames(beat)}</StageLabel>
    </>
  );
}
