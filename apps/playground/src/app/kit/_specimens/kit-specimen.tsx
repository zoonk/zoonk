"use client";

import { type KitPieceId } from "@/design-system/kit";
import { BeltSpecimen } from "./belt-specimen";
import { EnergySpecimen } from "./energy-specimen";
import { GainMeterSpecimen } from "./gain-meter-specimen";
import { LimitRowSpecimen } from "./limit-row-specimen";
import { SecondChoiceSpecimen } from "./second-choice-specimen";
import { StageSpecimen } from "./stage-specimen";
import { StopsSpecimen } from "./stops-specimen";
import { StorySpecimen } from "./story-specimen";
import { ExplainSpecimen, VerdictBarSpecimen } from "./verdict-bar-specimen";

type Specimen = (props: { state: string }) => React.ReactNode;

const SPECIMENS = {
  belt: BeltSpecimen,
  energy: EnergySpecimen,
  explain: ExplainSpecimen,
  "gain-meter": GainMeterSpecimen,
  "limit-row": LimitRowSpecimen,
  "second-choice": SecondChoiceSpecimen,
  stage: StageSpecimen,
  stops: StopsSpecimen,
  story: StorySpecimen,
  "verdict-bar": VerdictBarSpecimen,
} satisfies Record<KitPieceId, Specimen>;

const BY_ID: Readonly<Record<string, Specimen | undefined>> = SPECIMENS;

export function KitSpecimen({ piece, state }: { piece: string; state: string }) {
  const Specimen = BY_ID[piece];
  return Specimen ? <Specimen state={state} /> : null;
}
