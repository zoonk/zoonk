"use client";

import {
  type PlayScore,
  type PlayScorePart,
} from "@zoonk/core/library/instruments/play-score-contract";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { isSounded, partSequence } from "./play-sequence";
import { type PlayMark } from "./play-work";

/** Gaps take at most this share of a line, in percent, so a long tune's quick notes keep their width. */
const GAPS_SHARE = 15;
const WIDEST_GAP = "0.1875rem";

const OPEN = "ring-muted-foreground/60 bg-transparent ring-1 ring-inset";

const MARK_CLASS: Record<PlayMark, string> = {
  along: "bg-muted-foreground/35",
  heard: "bg-success",
  helped: OPEN,
  missed: OPEN,
  rest: "invisible",
};

/** A line for each time the part is played; one sound played again stays on its line. */
function linesOf({ steps, times }: Pick<PlayScorePart, "steps" | "times">) {
  const sequence = partSequence({ steps, times });
  const perLine = steps.length === 1 ? sequence.length : steps.length;

  return Array.from({ length: sequence.length / perLine }, (_, line) => ({
    from: line * perLine,
    steps: sequence.slice(line * perLine, (line + 1) * perLine),
  }));
}

function PlayedPart({ marks, part }: { marks: readonly PlayMark[]; part: PlayScorePart }) {
  const t = useExtracted();
  const played = partSequence(part).filter((step) => isSounded(step)).length;
  const heard = marks.filter((mark) => mark === "heard").length;
  // Play along listens to nothing, and a set opened again elsewhere no longer knows each note.
  const wasHeard = marks.some((mark) => mark !== "along" && mark !== "rest");

  return (
    <div className="@container flex flex-col gap-1">
      {wasHeard && (
        <p className="sr-only">
          {t("{heard, number} of {played, number} heard", { heard, played })}
        </p>
      )}
      {linesOf(part).map(({ from, steps }) => (
        <MeterParts
          className="h-5"
          dir="ltr"
          key={from}
          style={{ gap: `min(${WIDEST_GAP}, ${GAPS_SHARE / steps.length}cqi)` }}
        >
          {steps.map((step, index) => (
            <MeterPart
              className={MARK_CLASS[isSounded(step) ? (marks[from + index] ?? "along") : "rest"]}
              // oxlint-disable-next-line react/no-array-index-key -- A step is its place in the part.
              key={index}
              weight={step.beats}
            />
          ))}
        </MeterParts>
      ))}
    </div>
  );
}

type Played = { marks: readonly PlayMark[]; part: PlayScorePart };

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
export function PlayedStrips({
  marks,
  score,
}: {
  marks: readonly (readonly PlayMark[])[];
  score: PlayScore;
}) {
  const parts = score.parts.map((part, index) => ({ marks: marks[index] ?? [], part }));

  return (
    <div className="flex flex-col gap-6" data-slot="played-strips">
      {byTune(parts).map((group) => (
        <section className="flex flex-col gap-3" key={group[0]?.part.key}>
          {group[0]?.part.title && <h3 className="text-base font-medium">{group[0].part.title}</h3>}
          {group.map((played) => (
            <PlayedPart key={played.part.key} {...played} />
          ))}
        </section>
      ))}
    </div>
  );
}
