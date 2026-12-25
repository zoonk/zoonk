"use client";

import { GainMeter } from "@zoonk/learn/_components/gain-meter";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { useState } from "react";
import { SpecimenPage } from "./specimen-page";

const PLAN_BEFORE = 0.14;
const PLAN_GAINED = 0.04;
const PERCENT = 100;

const SHARES = [
  { before: 0, gained: 0 },
  { before: 0, gained: 0.01 },
  { before: 0, gained: 0.12 },
  { before: 0.5, gained: 0.005 },
  { before: 0.62, gained: 0.2 },
  { before: 0.9, gained: 0.1 },
  { before: 1, gained: 0 },
] as const;

function PlanStep({ arrives = false }: { arrives?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-sm">Your preparation</p>
      <p className="flex items-baseline justify-between gap-3">
        <BigQuantity>
          {`${Math.round((PLAN_BEFORE + PLAN_GAINED) * PERCENT)}% prepared`}
        </BigQuantity>
        <span className="text-success-text font-mono text-sm font-medium tabular-nums">
          +{Math.round(PLAN_GAINED * PERCENT)}
        </span>
      </p>
      <GainMeter arrives={arrives} before={PLAN_BEFORE} gained={PLAN_GAINED} />
    </div>
  );
}

/** The gain arrives on each press, so its one fill plays. */
function Live() {
  const [run, setRun] = useState(0);

  return (
    <SpecimenPage>
      <PlanStep arrives={run > 0} key={run} />
      <Button className="self-center" onClick={() => setRun(run + 1)} variant="outline">
        Gain
      </Button>
    </SpecimenPage>
  );
}

function Edges() {
  return (
    <SpecimenPage>
      {SHARES.map(({ before, gained }) => (
        <div className="flex flex-col gap-2" key={`${before}-${gained}`}>
          <span className="text-muted-foreground font-mono text-xs tabular-nums">
            {Math.round(before * PERCENT)} + {gained * PERCENT}
          </span>
          <GainMeter before={before} gained={gained} />
        </div>
      ))}
    </SpecimenPage>
  );
}

export function GainMeterSpecimen({ state }: { state: string }) {
  if (state === "line") {
    return (
      <SpecimenPage>
        <PlanStep />
      </SpecimenPage>
    );
  }

  return state === "edges" ? <Edges /> : <Live />;
}
