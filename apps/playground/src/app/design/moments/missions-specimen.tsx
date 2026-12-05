"use client";

import { MissionsRing } from "@zoonk/learn/buddies/missions-ring";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { BrainPowerReward } from "@zoonk/learn/missions/brain-power-reward";
import { Buddy } from "@zoonk/ui/components/buddy";
import { ADAPTERS, MissionsCompleteSpecimen } from "./celebration-specimens";

const REWARD_POINTS = 50;
const MISSIONS_TOTAL = 3;

function BuddyInRing({ done }: { done: number }) {
  return (
    <MissionsRing
      className="size-16"
      missions={{ done, total: MISSIONS_TOTAL }}
      moment={false}
      strokeWidth={2.5}
    >
      <Buddy
        beltColor="yellow"
        className="size-12"
        energy={80}
        kind="zu"
        studiedToday
        view="face"
      />
    </MissionsRing>
  );
}

export function MissionsSpecimen() {
  return (
    <div className="flex flex-col gap-10">
      <MissionsCompleteSpecimen />
      <LearnProvider adapters={ADAPTERS}>
        <MissionsChips />
      </LearnProvider>
    </div>
  );
}

function MissionsChips() {
  return (
    <div className="flex flex-wrap items-center gap-10">
      <div className="flex items-center gap-4">
        <BuddyInRing done={1} />
        <BrainPowerReward earned={false} points={REWARD_POINTS} />
        <span className="text-muted-foreground text-xs">Still to do</span>
      </div>
      <div className="flex items-center gap-4">
        <BuddyInRing done={MISSIONS_TOTAL} />
        <BrainPowerReward earned points={REWARD_POINTS} />
        <span className="text-muted-foreground text-xs">Every mission done</span>
      </div>
    </div>
  );
}
