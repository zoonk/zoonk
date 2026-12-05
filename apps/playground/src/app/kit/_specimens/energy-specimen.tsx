"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { useState } from "react";
import { SectionLabel, SpecimenPage } from "./specimen-page";

const PERCENT = 100;
const LOW = 35;
const GAIN = 45;
const NEARLY_OUT = 5;
const HALF = 50;
const HIGH = 80;
const CHARGES = [0, NEARLY_OUT, LOW, HALF, HIGH, PERCENT];

/** A charge gained on each press, so the cells' one fill plays. */
function Live() {
  const [charged, setCharged] = useState(false);
  const energy = charged ? LOW + GAIN : LOW;

  return (
    <SpecimenPage>
      <div className="flex min-h-60 flex-col items-center justify-center gap-4">
        <EnergyBattery
          className="w-44"
          from={charged ? LOW / PERCENT : undefined}
          key={energy}
          share={energy / PERCENT}
          size="object"
        />
        <span className="text-readout text-[4.5rem] leading-none">{energy}</span>
      </div>

      <Button className="self-center" onClick={() => setCharged(!charged)} variant="outline">
        {charged ? "Start over" : "Charge"}
      </Button>
    </SpecimenPage>
  );
}

function Levels() {
  return (
    <SpecimenPage>
      <div className="grid grid-cols-2 gap-x-8 gap-y-6">
        {CHARGES.map((charge) => (
          <div className="flex flex-col items-center gap-2" key={charge}>
            <EnergyBattery className="w-full max-w-40" share={charge / PERCENT} size="object" />
            <span className="text-muted-foreground font-mono text-xs tabular-nums">{charge}</span>
          </div>
        ))}
      </div>
    </SpecimenPage>
  );
}

function Marks() {
  return (
    <SpecimenPage>
      <SectionLabel>Statistics</SectionLabel>
      <ListGroup>
        {CHARGES.map((charge) => (
          <ListRowButton key={charge}>
            <ListRowIcon className="w-6 [&_svg]:h-auto [&_svg]:w-6">
              <EnergyBattery share={charge / PERCENT} />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>Energy</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{charge}%</ListRowTrailing>
          </ListRowButton>
        ))}
      </ListGroup>

      <SectionLabel>Every size</SectionLabel>
      <div className="flex items-end gap-6">
        <EnergyBattery className="w-4" share={HIGH / PERCENT} />
        <EnergyBattery className="w-6" share={HIGH / PERCENT} />
        <EnergyBattery className="w-10" share={HIGH / PERCENT} />
        <EnergyBattery className="w-16" share={HIGH / PERCENT} size="object" />
        <EnergyBattery className="w-28" share={HIGH / PERCENT} size="object" />
      </div>
    </SpecimenPage>
  );
}

export function EnergySpecimen({ state }: { state: string }) {
  if (state === "levels") {
    return <Levels />;
  }

  return state === "marks" ? <Marks /> : <Live />;
}
