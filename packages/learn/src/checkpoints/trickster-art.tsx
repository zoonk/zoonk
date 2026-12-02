"use client";

import { Burst } from "@zoonk/ui/components/burst";
import {
  type ActorHandle,
  type Reaction,
  type TricksterActName,
  TricksterActor,
} from "@zoonk/ui/components/trickster-actor";
import { STAGGER_MS } from "@zoonk/ui/lib/motion";
import { cn } from "@zoonk/ui/lib/utils";

/** How a duel ended for the learner. */
type DuelOutcome = "lost" | "won";

const STILL = { lost: "smug", won: "defeated" } as const;

/**
 * The Trickster behind his shield. A decided duel draws how it ended: the shield in two halves at
 * his feet, or whole in front of him. `reaction` is the act this moment plays once (an answer's
 * flinch, the showdown's defeat); the shield's break adds its burst. A revisit draws the act's
 * landing, still.
 */
export function TricksterArt({
  className,
  cracks = 0,
  outcome,
  reaction,
  ref,
}: {
  className?: string;
  cracks?: 0 | 1 | 2;
  outcome?: DuelOutcome;
  reaction?: Reaction<TricksterActName>;
  ref?: React.Ref<ActorHandle<TricksterActName>>;
}) {
  return (
    <span className="relative flex shrink-0" data-slot="trickster-art">
      <TricksterActor
        className={cn("size-28 sm:size-32", className)}
        cracks={cracks}
        expression={outcome && !reaction ? STILL[outcome] : "sly"}
        reaction={reaction}
        ref={ref}
      />
      {reaction?.act === "defeat" && (
        <Burst
          className="text-warning top-[73%] left-[18%]"
          delayMs={(reaction.delayMs ?? 0) + STAGGER_MS}
        />
      )}
    </span>
  );
}
