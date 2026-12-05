"use client";

import { type PhasePart, PhasesMeter } from "@zoonk/learn/_components/phases-meter";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { FlagIcon } from "lucide-react";
import { SpecimenPage } from "./specimen-page";

const HALF = 0.5;
const SHORTEST = 10;
const STEP = 7;
const SPREAD = 30;

const MANY_DONE = [1, 1, HALF];

const MANY: readonly PhasePart[] = Array.from({ length: 14 }, (_, index) => ({
  current: index === MANY_DONE.length - 1,
  key: index,
  share: MANY_DONE[index] ?? 0,
  weight: SHORTEST + ((index * STEP) % SPREAD),
}));

type Shot = {
  end: string;
  parts: readonly PhasePart[];
  place: string;
  start: string;
  when: string;
};

const SHOTS: Record<string, Shot> = {
  done: {
    end: "Done",
    parts: [
      { key: 1, share: 1, weight: 26 },
      { key: 2, share: 1, weight: 40 },
      { key: 3, share: 1, weight: 60 },
    ],
    place: "Advanced quantum physics",
    start: "100% done",
    when: "Jul 2027",
  },
  exam: {
    end: "352 days left",
    parts: [
      { key: 1, share: 1, weight: 90 },
      { current: true, key: 2, share: 0.4, weight: 120 },
      { key: 3, weight: 80 },
      { key: 4, weight: 62 },
    ],
    place: "Practice by subject",
    start: "14% prepared",
    when: "Mar 7, 2027",
  },
  many: {
    end: "Dec 2028",
    parts: MANY,
    place: "Thermodynamics",
    start: "12% done",
    when: "Feb 2027",
  },
  plan: {
    end: "Jul 2027",
    parts: [
      { current: true, key: 1, share: 0.25, weight: 26 },
      { key: 2, weight: 30 },
      { key: 3, weight: 88 },
      { key: 4, weight: 60 },
      { key: 5, weight: 30 },
    ],
    place: "The math physics uses",
    start: "3% done",
    when: "Sat, Dec 26",
  },
  short: {
    end: "96 days left",
    parts: [
      { current: true, key: 1, share: 0.35, weight: 40 },
      { key: 2, weight: 56 },
      { key: 3, uncovered: true, weight: 50 },
      { key: 4, uncovered: true, weight: 30 },
    ],
    place: "Foundations",
    start: "14% prepared",
    when: "Mar 7, 2027",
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
        <p className="flex items-baseline justify-between gap-3">
          <BigQuantity className="text-[2.25rem] leading-none">{shot.start}</BigQuantity>
          <span className="flex items-baseline gap-1.5">
            <FlagIcon aria-hidden="true" className="text-muted-foreground size-3.5 self-center" />
            <BigQuantity className="text-[2.25rem] leading-none">{shot.end}</BigQuantity>
          </span>
        </p>
        <PhasesMeter parts={shot.parts} />
        <p className="flex justify-between gap-3 text-xs">
          <span className="font-medium">{shot.place}</span>
          <span className="text-muted-foreground font-mono">{shot.when}</span>
        </p>
      </div>
    </SpecimenPage>
  );
}
