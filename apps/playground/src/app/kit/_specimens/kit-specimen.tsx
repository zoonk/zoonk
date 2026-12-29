"use client";

import { type KitPieceId } from "@/design-system/kit";
import { BeltSpecimen } from "./belt-specimen";
import { CoverSpecimen } from "./cover-specimen";
import { DateLeafSpecimen } from "./date-leaf-specimen";
import { DuelHeaderSpecimen } from "./duel-header-specimen";
import { DuelIntroSpecimen } from "./duel-intro-specimen";
import { DuelSpecimen } from "./duel-specimen";
import { EnergySpecimen } from "./energy-specimen";
import { GainMeterSpecimen } from "./gain-meter-specimen";
import { LearnSpecimen } from "./learn-specimen";
import { LessonPictureSpecimen } from "./lesson-picture-specimen";
import { LimitRowSpecimen } from "./limit-row-specimen";
import { RoadSpecimen } from "./road-specimen";
import { SecondChoiceSpecimen } from "./second-choice-specimen";
import { SetSpecimen } from "./set-specimen";
import { StageEndSpecimen, StageLessonSpecimen } from "./stage-end-specimen";
import { StageListSpecimen } from "./stage-list-specimen";
import { StopsSpecimen } from "./stops-specimen";
import { StorySpecimen } from "./story-specimen";
import { UpNextSpecimen } from "./up-next-specimen";
import { ExplainSpecimen, VerdictBarSpecimen } from "./verdict-bar-specimen";
import { WeekRowSpecimen } from "./week-row-specimen";

type Specimen = (props: { state: string }) => React.ReactNode;

const SPECIMENS = {
  belt: BeltSpecimen,
  cover: CoverSpecimen,
  "date-leaf": DateLeafSpecimen,
  duel: DuelSpecimen,
  "duel-header": DuelHeaderSpecimen,
  "duel-intro": DuelIntroSpecimen,
  energy: EnergySpecimen,
  explain: ExplainSpecimen,
  "gain-meter": GainMeterSpecimen,
  learn: LearnSpecimen,
  "lesson-picture": LessonPictureSpecimen,
  "limit-row": LimitRowSpecimen,
  road: RoadSpecimen,
  "second-choice": SecondChoiceSpecimen,
  set: SetSpecimen,
  "stage-end": StageEndSpecimen,
  "stage-lesson": StageLessonSpecimen,
  "stage-list": StageListSpecimen,
  stops: StopsSpecimen,
  story: StorySpecimen,
  "up-next": UpNextSpecimen,
  "verdict-bar": VerdictBarSpecimen,
  "week-row": WeekRowSpecimen,
} satisfies Record<KitPieceId, Specimen>;

const BY_ID: Readonly<Record<string, Specimen | undefined>> = SPECIMENS;

export function KitSpecimen({ piece, state }: { piece: string; state: string }) {
  const Specimen = BY_ID[piece];
  return Specimen ? <Specimen state={state} /> : null;
}
