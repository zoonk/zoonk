"use client";

import { ExamDateReadout } from "@zoonk/learn/_components/exam-date";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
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
          <BigQuantity>18% prepared</BigQuantity>
          <ExamDateReadout examDate={{ ...shot, date }} />
        </p>
        <Meter>
          <MeterFill className="bg-success" share={0.18} />
        </Meter>
      </div>
    </SpecimenPage>
  );
}
