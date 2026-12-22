"use client";

import { useState } from "react";
import { COPY } from "./copy";
import { LevelBar } from "./level-bar";
import { type ListeningSession } from "./listening-session";
import { PlayStep } from "./play-step";
import { sungItems } from "./test-items";
import { type TestResult } from "./test-result";
import { useHeard } from "./use-heard";
import { useNames } from "./use-names";

const HOLD_SECONDS = 1;
const SAME_NOTE = 0.7;

type Hold = { midi: number; since: number };

function HoldNote({
  onHeld,
  session,
}: {
  onHeld: (midi: number) => void;
  session: ListeningSession;
}) {
  const { noteName } = useNames();
  const [hold, setHold] = useState<Hold | null>(null);

  useHeard(session, ({ midi, seconds }) => {
    if (midi === null) {
      setHold(null);
      return;
    }

    if (!hold || Math.abs(hold.midi - midi) > SAME_NOTE) {
      setHold({ midi, since: seconds });
      return;
    }

    if (seconds - hold.since >= HOLD_SECONDS) {
      onHeld(Math.round(midi));
    }
  });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-balance">{COPY.hold}</h1>
      <p className="min-h-14 text-center text-4xl font-semibold">
        {hold && noteName(Math.round(hold.midi))}
      </p>
      <LevelBar session={session} />
    </div>
  );
}

export function SingStep({
  onDone,
  session,
}: {
  onDone: (results: TestResult[]) => void;
  session: ListeningSession;
}) {
  const [held, setHeld] = useState<number | null>(null);

  return held === null ? (
    <HoldNote onHeld={setHeld} session={session} />
  ) : (
    <PlayStep isSung items={sungItems(held)} onDone={onDone} session={session} />
  );
}
