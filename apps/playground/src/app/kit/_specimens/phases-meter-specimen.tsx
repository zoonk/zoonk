"use client";

import { type PhasePart, PhasesMeter } from "@zoonk/learn/_components/phases-meter";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { SpecimenPage } from "./specimen-page";

const HALF = 0.5;
const SHORTEST = 10;
const STEP = 7;
const SPREAD = 30;

const MANY_DONE = [1, 1, HALF];

const MANY: readonly PhasePart[] = Array.from({ length: 14 }, (_, index) => ({
  key: index,
  share: MANY_DONE[index] ?? 0,
  weight: SHORTEST + ((index * STEP) % SPREAD),
}));

type Shot = { parts: readonly PhasePart[]; start: string };

const SHOTS: Record<string, Shot> = {
  done: {
    parts: [
      { key: 1, share: 1, weight: 26 },
      { key: 2, share: 1, weight: 40 },
      { key: 3, share: 1, weight: 60 },
    ],
    start: "100% done",
  },
  exam: {
    parts: [
      { key: 1, share: 1, weight: 90 },
      { key: 2, share: 0.4, weight: 120 },
      { key: 3, weight: 80 },
      { key: 4, weight: 62 },
    ],
    start: "14% prepared",
  },
  many: { parts: MANY, start: "12% done" },
  plan: {
    parts: [
      { key: 1, share: 0.25, weight: 26 },
      { key: 2, weight: 30 },
      { key: 3, weight: 88 },
      { key: 4, weight: 60 },
      { key: 5, weight: 30 },
    ],
    start: "3% done",
  },
};

export function PhasesMeterSpecimen({ state }: { state: string }) {
  const shot = SHOTS[state] ?? SHOTS.plan;

  if (!shot) {
    return null;
  }

  return (
    <SpecimenPage>
      <div className="flex flex-col gap-2.5">
        <BigQuantity className="text-4xl leading-none">{shot.start}</BigQuantity>
        <PhasesMeter parts={shot.parts} />
      </div>
    </SpecimenPage>
  );
}
