"use client";

import {
  type CeremonyMilestone,
  MilestoneCeremony,
} from "@zoonk/learn/ceremonies/milestone-ceremony";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { Button } from "@zoonk/ui/components/button";
import { useState } from "react";
import { ADAPTERS, BUDDY, ignore } from "./celebration-specimens";

const CEREMONIES: readonly { label: string; milestone: CeremonyMilestone }[] = [
  { label: "New belt", milestone: { id: "belt", key: "orange", kind: "belt" } },
  { label: "Buddy grows", milestone: { id: "stage", key: "young", kind: "buddyStage" } },
  { label: "New glasses", milestone: { id: "glasses", key: "star", kind: "glasses" } },
];

export function CeremonySpecimen() {
  const [open, setOpen] = useState<CeremonyMilestone | null>(null);

  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className="flex flex-wrap gap-2">
        {CEREMONIES.map(({ label, milestone }) => (
          <Button key={milestone.id} onClick={() => setOpen(milestone)} variant="outline">
            {label}
          </Button>
        ))}
      </div>

      {open && (
        <MilestoneCeremony
          buddy={BUDDY}
          key={open.id}
          milestone={open}
          onClose={() => setOpen(null)}
          onShown={ignore}
          onWearGlasses={async () => true}
        />
      )}
    </LearnProvider>
  );
}
