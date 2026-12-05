"use client";

import { GainMeter } from "@zoonk/learn/_components/gain-meter";
import { StageObject, StageTitle } from "@zoonk/learn/_components/stage";
import { StageGoal } from "@zoonk/learn/_components/stage-objects";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { useState } from "react";
import { StageScreen } from "./stage-screen";

const BEFORE = 0.38;
const GAINED = 0.03;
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

function Page({ children }: { children: React.ReactNode }) {
  return <div className="max-w-column mx-auto flex w-full flex-col gap-6 p-6">{children}</div>;
}

function Goal({ arrives }: { arrives: boolean }) {
  return (
    <StageScreen
      current={0}
      shot={{
        body: (
          <>
            <StageObject>
              <StageGoal arrives={arrives} before={BEFORE} gained={GAINED} />
            </StageObject>
            <StageTitle>ENEM preparation</StageTitle>
          </>
        ),
      }}
      total={1}
    />
  );
}

function PlanStep({ arrives = false }: { arrives?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-sm">Your preparation</p>
      <p className="flex items-baseline justify-between gap-3">
        <BigQuantity className="text-[2.75rem] leading-none">
          {`${Math.round((PLAN_BEFORE + PLAN_GAINED) * PERCENT)}% prepared`}
        </BigQuantity>
        <span className="text-success-text font-mono text-sm font-medium tabular-nums">
          +{Math.round(PLAN_GAINED * PERCENT)}
        </span>
      </p>
      <GainMeter arrives={arrives} before={PLAN_BEFORE} gained={PLAN_GAINED} size="line" />
    </div>
  );
}

/** Both sizes with the gain arriving on each press, so its one fill plays. */
function Live() {
  const [run, setRun] = useState(0);

  return (
    <Page>
      <GainMeter arrives={run > 0} before={BEFORE} gained={0.12} key={`stage-${run}`} />
      <PlanStep arrives={run > 0} key={`line-${run}`} />
      <Button className="self-center" onClick={() => setRun(run + 1)} variant="outline">
        Gain
      </Button>
    </Page>
  );
}

function Edges() {
  return (
    <Page>
      {SHARES.map(({ before, gained }) => (
        <div className="flex flex-col gap-2" key={`${before}-${gained}`}>
          <span className="text-muted-foreground font-mono text-xs tabular-nums">
            {Math.round(before * PERCENT)} + {gained * PERCENT}
          </span>
          <GainMeter before={before} gained={gained} />
          <GainMeter before={before} gained={gained} size="line" />
        </div>
      ))}
    </Page>
  );
}

export function GainMeterSpecimen({ state }: { state: string }) {
  if (state === "stage") {
    return <Goal arrives={false} />;
  }

  if (state === "line") {
    return (
      <Page>
        <PlanStep />
      </Page>
    );
  }

  return state === "edges" ? <Edges /> : <Live />;
}
