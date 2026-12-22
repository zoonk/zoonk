"use client";

import { Button } from "@zoonk/ui/components/button";
import { COPY } from "./copy";
import { TEST_INSTRUMENTS, type TestInstrument } from "./test-instruments";

export type Pick =
  | { instrument: TestInstrument; kind: "instrument"; play: "chords" | "notes" }
  | { kind: "speaker" };

export function PickStep({
  isOpening,
  onPick,
  problem,
}: {
  isOpening: boolean;
  onPick: (pick: Pick) => void;
  problem: string | null;
}) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-balance">{COPY.pick}</h1>

      <p aria-live="polite" className="text-muted-foreground empty:hidden">
        {isOpening ? COPY.opening : problem}
      </p>

      <ul className="divide-y">
        {TEST_INSTRUMENTS.map((instrument) => (
          <li className="flex items-center justify-between gap-3 py-2" key={instrument.name}>
            <span className="font-medium">{instrument.name}</span>
            <span className="flex gap-2">
              {instrument.chords && (
                <Button
                  aria-label={`${instrument.name}: ${COPY.chords}`}
                  disabled={isOpening}
                  onClick={() => onPick({ instrument, kind: "instrument", play: "chords" })}
                  variant="outline"
                >
                  {COPY.chords}
                </Button>
              )}
              <Button
                aria-label={`${instrument.name}: ${COPY.notes}`}
                disabled={isOpening}
                onClick={() => onPick({ instrument, kind: "instrument", play: "notes" })}
                variant="outline"
              >
                {instrument.kind === "instrument" ? COPY.notes : COPY.start}
              </Button>
            </span>
          </li>
        ))}
      </ul>

      <Button disabled={isOpening} onClick={() => onPick({ kind: "speaker" })} variant="secondary">
        {COPY.laptop}
      </Button>
    </div>
  );
}
