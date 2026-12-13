"use client";

import { type KitPieceId } from "@/design-system/kit";
import { BeltSpecimen } from "./belt-specimen";
import { DateLeafSpecimen } from "./date-leaf-specimen";
import { DuelHeaderSpecimen } from "./duel-header-specimen";
import { DuelIntroSpecimen } from "./duel-intro-specimen";
import { DuelSpecimen } from "./duel-specimen";
import { EnergySpecimen } from "./energy-specimen";
import { ExamDateSpecimen } from "./exam-date-specimen";
import { GainMeterSpecimen } from "./gain-meter-specimen";
import { LimitRowSpecimen } from "./limit-row-specimen";
import { PhasesMeterSpecimen } from "./phases-meter-specimen";
import { SecondChoiceSpecimen } from "./second-choice-specimen";
import { SetSpecimen } from "./set-specimen";
import { StageSpecimen } from "./stage-specimen";
import { StopsSpecimen } from "./stops-specimen";
import { StorySpecimen } from "./story-specimen";
import { ExplainSpecimen, VerdictBarSpecimen } from "./verdict-bar-specimen";
import { WeekRowSpecimen } from "./week-row-specimen";

type Specimen = (props: { state: string }) => React.ReactNode;

const SPECIMENS = {
  belt: BeltSpecimen,
  "date-leaf": DateLeafSpecimen,
  duel: DuelSpecimen,
  "duel-header": DuelHeaderSpecimen,
  "duel-intro": DuelIntroSpecimen,
  energy: EnergySpecimen,
  "exam-date": ExamDateSpecimen,
  explain: ExplainSpecimen,
  "gain-meter": GainMeterSpecimen,
  "limit-row": LimitRowSpecimen,
  "phases-meter": PhasesMeterSpecimen,
  "second-choice": SecondChoiceSpecimen,
  set: SetSpecimen,
  stage: StageSpecimen,
  stops: StopsSpecimen,
  story: StorySpecimen,
  "verdict-bar": VerdictBarSpecimen,
  "week-row": WeekRowSpecimen,
} satisfies Record<KitPieceId, Specimen>;

const BY_ID: Readonly<Record<string, Specimen | undefined>> = SPECIMENS;

export function KitSpecimen({ piece, state }: { piece: string; state: string }) {
  const Specimen = BY_ID[piece];
  return Specimen ? <Specimen state={state} /> : null;
}
