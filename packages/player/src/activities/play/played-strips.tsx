"use client";

import { type PlayMark, type PlayedSet } from "@zoonk/core/library/instruments/play-contract";
import {
  type PlayScore,
  type PlayScorePart,
} from "@zoonk/core/library/instruments/play-score-contract";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useStepName } from "./use-step-name";

/** Gaps take at most this share of a line, in percent, so a long tune's quick notes keep their width. */
const GAPS_SHARE = 15;
const WIDEST_GAP = "0.1875rem";

type Played = { marks: readonly PlayMark[]; part: PlayScorePart };

type Block = "along" | "heard" | "open" | "rest";

const BLOCK_CLASS: Record<Block, string> = {
  along: "bg-muted-foreground/35",
  heard: "bg-success",
  open: "ring-muted-foreground @container flex items-center justify-center bg-transparent ring-2 ring-inset",
  rest: "invisible",
};

/** Whoever got through a note the app listened for, it was heard or it wasn't. */
function blockOf({ listened, mark }: { listened: boolean; mark: PlayMark }): Block {
  if (mark === "rest" || mark === "heard") {
    return mark;
  }

  return listened ? "open" : "along";
}

const LONG_NAME = 4;

/** The room a name needs in its block. A block with less has none. */
function nameClass(name: string): string {
  if (name.length === 1) {
    return "@min-[1.125rem]:block";
  }

  if (name.length === 2) {
    return "@min-[1.625rem]:block";
  }

  return name.length <= LONG_NAME ? "@min-[2.75rem]:block" : "@min-[4rem]:block";
}

/** A line for each time the part is played; one sound played again stays on its line. */
function linesOf({ marks, part: { steps } }: Played): PlayMark[][] {
  const perLine = steps.length === 1 ? marks.length : steps.length;

  return Array.from({ length: marks.length / perLine }, (_, line) =>
    marks.slice(line * perLine, (line + 1) * perLine),
  );
}

function PlayedPart({ listened, marks, part }: Played & { listened: boolean }) {
  const t = useExtracted();
  const nameOf = useStepName(part);
  const played = marks.filter((mark) => mark !== "rest").length;
  const heard = marks.filter((mark) => mark === "heard").length;

  return (
    <div className="@container flex flex-col gap-1">
      {listened && (
        <p className="sr-only">
          {t("{heard, number} of {played, number} heard", { heard, played })}
        </p>
      )}
      {linesOf({ marks, part }).map((line, index) => (
        <MeterParts
          className="h-7"
          dir="ltr"
          // oxlint-disable-next-line react/no-array-index-key -- A line is its turn through the part.
          key={index}
          style={{ gap: `min(${WIDEST_GAP}, ${GAPS_SHARE / line.length}cqi)` }}
        >
          {line.map((mark, place) => {
            const step = part.steps[place % part.steps.length];
            const block = blockOf({ listened, mark });
            const name = step && block === "open" ? nameOf(step) : null;

            return (
              <MeterPart
                className={BLOCK_CLASS[block]}
                // oxlint-disable-next-line react/no-array-index-key -- A step is its place in the part.
                key={place}
                weight={step?.beats}
              >
                {name && (
                  <span
                    className={cn("hidden text-base leading-none font-semibold", nameClass(name))}
                  >
                    {name}
                  </span>
                )}
              </MeterPart>
            );
          })}
        </MeterParts>
      ))}
    </div>
  );
}

/** Parts of one tune played one after another share its name. */
function byTune(parts: readonly Played[]): Played[][] {
  const groups: Played[][] = [];

  for (const played of parts) {
    const last = groups.at(-1);

    if (last && played.part.title && last[0]?.part.title === played.part.title) {
      last.push(played);
    } else {
      groups.push([played]);
    }
  }

  return groups;
}

/**
 * The learner's own set as it was played, a block for each sound: filled when it was heard, open and
 * named when it wasn't. A set nobody listened to is gray.
 */
export function PlayedStrips({ played, score }: { played: PlayedSet; score: PlayScore }) {
  const parts = score.parts.map((part) => ({
    marks: played.parts.find(({ key }) => key === part.key)?.marks ?? [],
    part,
  }));

  return (
    <div className="flex flex-col gap-6" data-slot="played-strips">
      {byTune(parts).map((group) => (
        <section className="flex flex-col gap-3" key={group[0]?.part.key}>
          {group[0]?.part.title && <h3 className="text-base font-medium">{group[0].part.title}</h3>}
          {group.map((own) => (
            <PlayedPart key={own.part.key} listened={played.listened} {...own} />
          ))}
        </section>
      ))}
    </div>
  );
}
