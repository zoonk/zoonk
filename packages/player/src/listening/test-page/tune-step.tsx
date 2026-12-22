"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { readString } from "../tuner";
import { COPY } from "./copy";
import { LevelBar } from "./level-bar";
import { type ListeningSession } from "./listening-session";
import { useHeard, useReading } from "./use-heard";
import { useNames } from "./use-names";

const HALF = 50;
const NEEDLE_CENTS = 50;

function Needle({ cents }: { cents: number | null }) {
  const place =
    HALF + (Math.max(-NEEDLE_CENTS, Math.min(NEEDLE_CENTS, cents ?? 0)) / NEEDLE_CENTS) * HALF;

  return (
    <div aria-hidden="true" className="bg-surface-3 relative h-3 rounded-full">
      <span className="bg-success/50 absolute inset-y-0 left-1/2 w-[16%] -translate-x-1/2" />
      {cents !== null && (
        <span
          className="bg-foreground absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full"
          style={{ left: `${place}%` }}
        />
      )}
    </div>
  );
}

export function TuneStep({
  onDone,
  session,
  strings,
}: {
  onDone: () => void;
  session: ListeningSession;
  strings: readonly number[];
}) {
  const { noteName } = useNames();
  const midi = useReading(session)?.midi ?? null;
  const reading = midi === null ? null : readString({ midi, strings });
  const [tuned, setTuned] = useState<readonly number[]>([]);

  useHeard(session, (heard) => {
    const string = heard.midi === null ? null : readString({ midi: heard.midi, strings });

    if (string?.isInTune && !tuned.includes(string.stringIndex)) {
      setTuned([...tuned, string.stringIndex]);
    }
  });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-balance">{COPY.tune}</h1>

      <ul className="flex flex-wrap justify-between gap-2">
        {strings.map((string, index) => (
          <li
            className={cn(
              "flex size-12 items-center justify-center rounded-full border text-sm font-medium",
              reading?.stringIndex === index && "border-foreground border-2",
              tuned.includes(index) && "text-success",
            )}
            key={string}
          >
            {tuned.includes(index) ? (
              <CheckIcon aria-label={`${noteName(string)}: ${COPY.tuned}`} className="size-5" />
            ) : (
              noteName(string)
            )}
          </li>
        ))}
      </ul>

      <Needle cents={reading?.cents ?? null} />

      <p
        className="min-h-9 text-center text-3xl font-semibold tabular-nums"
        data-cents={reading?.cents}
      >
        {reading ? `${reading.cents > 0 ? "+" : ""}${reading.cents}` : null}
      </p>

      <LevelBar session={session} />
      <Button onClick={onDone} size="xl">
        {COPY.start}
      </Button>
    </div>
  );
}
