"use client";

import { type KitPieceId } from "@/design-system/kit";
import { BeltSpecimen } from "./belt-specimen";
import { DateLeafSpecimen } from "./date-leaf-specimen";
import { DuelHeaderSpecimen } from "./duel-header-specimen";
import { DuelIntroSpecimen } from "./duel-intro-specimen";
import { DuelSpecimen } from "./duel-specimen";
import { EnergySpecimen } from "./energy-specimen";
import { GainMeterSpecimen } from "./gain-meter-specimen";
import { LimitRowSpecimen } from "./limit-row-specimen";
import { PhasesMeterSpecimen } from "./phases-meter-specimen";
import { SecondChoiceSpecimen } from "./second-choice-specimen";
import { StageSpecimen } from "./stage-specimen";
import { StandingRowSpecimen } from "./standing-row-specimen";
import { StopsSpecimen } from "./stops-specimen";
import { StorySpecimen } from "./story-specimen";
import { ExplainSpecimen, VerdictBarSpecimen } from "./verdict-bar-specimen";
import { WeekGridSpecimen } from "./week-grid-specimen";

type Specimen = (props: { state: string }) => React.ReactNode;

const SPECIMENS = {
  belt: BeltSpecimen,
  "date-leaf": DateLeafSpecimen,
  duel: DuelSpecimen,
  "duel-header": DuelHeaderSpecimen,
  "duel-intro": DuelIntroSpecimen,
  energy: EnergySpecimen,
  explain: ExplainSpecimen,
  "gain-meter": GainMeterSpecimen,
  "limit-row": LimitRowSpecimen,
  "phases-meter": PhasesMeterSpecimen,
  "second-choice": SecondChoiceSpecimen,
  stage: StageSpecimen,
  "standing-row": StandingRowSpecimen,
  stops: StopsSpecimen,
  story: StorySpecimen,
  "verdict-bar": VerdictBarSpecimen,
  "week-grid": WeekGridSpecimen,
} satisfies Record<KitPieceId, Specimen>;

const BY_ID: Readonly<Record<string, Specimen | undefined>> = SPECIMENS;

export function KitSpecimen({ piece, state }: { piece: string; state: string }) {
  const Specimen = BY_ID[piece];
  return Specimen ? <Specimen state={state} /> : null;
}
