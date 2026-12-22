"use client";

import { type PlayMark, type PlayedSet } from "@zoonk/core/library/instruments/play-contract";
import {
  type PlayScore,
  type PlayScorePart,
} from "@zoonk/core/library/instruments/play-score-contract";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";

/** Gaps take at most this share of a line, in percent, so a long tune's quick notes keep their width. */
const GAPS_SHARE = 15;
const WIDEST_GAP = "0.1875rem";

type Played = { marks: readonly PlayMark[]; part: PlayScorePart };

const OPEN = "ring-muted-foreground/60 bg-transparent ring-1 ring-inset";

const MARK_CLASS: Record<PlayMark, string> = {
  along: "bg-muted-foreground/35",
  heard: "bg-success",
  helped: OPEN,
  missed: OPEN,
  rest: "invisible",
};

/** A line for each time the part is played; one sound played again stays on its line. */
function linesOf({ marks, part: { steps } }: Played): PlayMark[][] {
  const perLine = steps.length === 1 ? marks.length : steps.length;

  return Array.from({ length: marks.length / perLine }, (_, line) =>
    marks.slice(line * perLine, (line + 1) * perLine),
  );
}

function PlayedPart({ marks, part }: Played) {
  const t = useExtracted();
  const played = marks.filter((mark) => mark !== "rest").length;
  const heard = marks.filter((mark) => mark === "heard").length;
  // Play along listens to nothing.
  const wasHeard = marks.some((mark) => mark !== "along" && mark !== "rest");

  return (
    <div className="@container flex flex-col gap-1">
      {wasHeard && (
        <p className="sr-only">
          {t("{heard, number} of {played, number} heard", { heard, played })}
        </p>
      )}
      {linesOf({ marks, part }).map((line, index) => (
        <MeterParts
          className="h-5"
          dir="ltr"
          // oxlint-disable-next-line react/no-array-index-key -- A line is its turn through the part.
          key={index}
          style={{ gap: `min(${WIDEST_GAP}, ${GAPS_SHARE / line.length}cqi)` }}
        >
          {line.map((mark, step) => (
            <MeterPart
              className={MARK_CLASS[mark]}
              // oxlint-disable-next-line react/no-array-index-key -- A step is its place in the part.
              key={step}
              weight={part.steps[step % part.steps.length]?.beats}
            />
          ))}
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

/** The learner's own set as it was played, a block for each sound: filled when it was heard, open when it wasn't. */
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
            <PlayedPart key={own.part.key} {...own} />
          ))}
        </section>
      ))}
    </div>
  );
}
