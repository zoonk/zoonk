"use client";

import { MissionsRing } from "@zoonk/learn/buddies/missions-ring";
import { Buddy } from "@zoonk/ui/components/buddy";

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
    <div className="flex flex-wrap items-center gap-10">
      <div className="flex items-center gap-4">
        <BuddyInRing done={1} />
        <span className="text-muted-foreground text-xs">Still to do</span>
      </div>
      <div className="flex items-center gap-4">
        <BuddyInRing done={MISSIONS_TOTAL} />
        <span className="text-muted-foreground text-xs">Every mission done</span>
      </div>
    </div>
  );
}
