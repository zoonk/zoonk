"use client";

import { ExamDateReadout } from "@zoonk/learn/_components/exam-date";
import { PhasesMeter } from "@zoonk/learn/_components/phases-meter";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { SpecimenPage } from "./specimen-page";

const SHOTS: Readonly<Record<string, { estimated: boolean; namedMonth: boolean }>> = {
  confirmed: { estimated: false, namedMonth: false },
  estimated: { estimated: true, namedMonth: false },
  month: { estimated: false, namedMonth: true },
};

/** Over the plan's meter, as the Plan of an exam leads. */
export function ExamDateSpecimen({ state }: { state: string }) {
  const shot = SHOTS[state] ?? { estimated: false, namedMonth: false };
  const date = shot.namedMonth ? "2027-03-01" : "2027-03-14";

  return (
    <SpecimenPage>
      <div className="flex flex-col gap-3">
        <p className="flex items-end justify-between gap-3">
          <BigQuantity className="text-4xl leading-none">18% prepared</BigQuantity>
          <ExamDateReadout examDate={{ ...shot, date }} />
        </p>
        <PhasesMeter parts={[{ key: 1, share: 0.18, weight: 1 }]} />
      </div>
    </SpecimenPage>
  );
}
