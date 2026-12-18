"use client";

import { type SituationSnapshot } from "@zoonk/core/library/simulations/situation-run";
import { type SituationBeat } from "@zoonk/core/library/steps/contract/simulation-content";
import { type useSituationWords } from "./use-situation-words";

/** A conversation view's people, each line under its speaker. */
export function SituationLines({ lines }: { lines: NonNullable<SituationBeat["lines"]> }) {
  return (
    <ul className="flex flex-col gap-3" data-slot="situation-lines">
      {lines.map((line) => (
        <li className="flex flex-col gap-0.5" key={`${line.speaker}:${line.text}`}>
          <span className="text-muted-foreground text-sm">{line.speaker}</span>
          <span className="text-lg">{line.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** What the run left, as label and value rows. */
export function SituationReadings({
  readings,
  run,
  words,
}: {
  readings: readonly string[];
  run: SituationSnapshot;
  words: ReturnType<typeof useSituationWords>;
}) {
  const rows = readings.flatMap((id) => words.reading(id, run) ?? []);

  return (
    <dl className="w-full" data-slot="situation-readings">
      {rows.map((row) => (
        <div
          className="border-border flex items-baseline justify-between gap-4 border-b py-3"
          key={row.label}
        >
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className="text-lg font-semibold tabular-nums">{row.text}</dd>
        </div>
      ))}
    </dl>
  );
}
