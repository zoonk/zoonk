"use client";

import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { MissionTrack } from "@zoonk/learn/missions/mission-track";
import { LevelBelt } from "@zoonk/ui/components/belt";
import { Burst } from "@zoonk/ui/components/burst";
import { CountUp } from "@zoonk/ui/components/count-up";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, StarIcon } from "lucide-react";

const EARNED = 27;
const TILE_EARNED = 12;
const BONUS = 50;

type Missions = React.ComponentProps<typeof MissionTrack>["missions"];

const BEFORE: Missions = [
  { done: 1, kind: "review", total: 1 },
  { done: 1, kind: "somethingNew", total: 2 },
  { done: 0, kind: "practice", total: 1 },
];

const AFTER = BEFORE.map((mission) =>
  mission.kind === "somethingNew" ? { ...mission, done: mission.total } : mission,
);

function plus(value: number): string {
  return `+${value}`;
}

export function CountDemo() {
  return (
    <div className="flex flex-wrap items-end gap-10">
      <p className="flex items-baseline gap-2">
        <CountUp className="text-readout text-brain-text" format={plus} value={EARNED} />
        <span className="text-muted-foreground text-sm font-medium">Brain Power</span>
      </p>

      <p className={cn(SURFACE_CLASS, "flex flex-col gap-1 px-4 py-3")}>
        <span className="text-muted-foreground text-xs">Brain Power</span>
        <CountUp className="text-readout text-2xl" format={plus} value={TILE_EARNED} />
      </p>
    </div>
  );
}

export function SettleDemo() {
  return (
    <div className="flex flex-wrap items-center gap-10">
      <LevelBelt arrives={{ delayMs: 0 }} className="w-32" color="orange" level={4} />

      <CheckIcon aria-hidden="true" className="text-success animate-settle size-5" />

      <StarIcon aria-hidden="true" className="fill-success text-success animate-settle size-5" />
    </div>
  );
}

export function FillDemo() {
  return (
    <div className="flex max-w-xs flex-col gap-5">
      <MissionTrack delayMs={0} from={BEFORE} label="Missions" missions={AFTER} />
    </div>
  );
}

export function BurstDemo() {
  return (
    <span className="relative flex w-fit flex-col items-start gap-1 px-10 py-6">
      <span className="text-readout text-brain-text">{plus(BONUS)}</span>
      <span className="text-muted-foreground text-xs">Brain Power</span>
      <Burst className="text-brain top-10 left-16" />
    </span>
  );
}
