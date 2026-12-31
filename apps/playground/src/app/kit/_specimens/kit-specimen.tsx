"use client";

import { type KitPieceId } from "@/design-system/kit";
import { BeltSpecimen } from "./belt-specimen";
import { CourseCoverSpecimen } from "./course-cover-specimen";
import { CoverSpecimen } from "./cover-specimen";
import { DateLeafSpecimen } from "./date-leaf-specimen";
import { DuelHeaderSpecimen } from "./duel-header-specimen";
import { DuelIntroSpecimen } from "./duel-intro-specimen";
import { DuelSpecimen } from "./duel-specimen";
import { EnergySpecimen } from "./energy-specimen";
import { GainMeterSpecimen } from "./gain-meter-specimen";
import { GroundSpecimen } from "./ground-specimen";
import { LearnSpecimen } from "./learn-specimen";
import { LessonPictureSpecimen } from "./lesson-picture-specimen";
import { LimitRowSpecimen } from "./limit-row-specimen";
import { PeopleMeterSpecimen } from "./people-meter-specimen";
import { PersonFaceSpecimen } from "./person-face-specimen";
import { PictureCardSpecimen, PictureRowSpecimen } from "./picture-card-specimen";
import { RoadSpecimen } from "./road-specimen";
import { SecondChoiceSpecimen } from "./second-choice-specimen";
import { StageEndSpecimen, StageLessonSpecimen } from "./stage-end-specimen";
import { StageListSpecimen } from "./stage-list-specimen";
import { StickersSpecimen } from "./stickers-specimen";
import { StopsSpecimen } from "./stops-specimen";
import { StorySpecimen } from "./story-specimen";
import { UpNextSpecimen } from "./up-next-specimen";
import { ExplainSpecimen, VerdictBarSpecimen } from "./verdict-bar-specimen";

type Specimen = (props: { state: string }) => React.ReactNode;

const SPECIMENS = {
  belt: BeltSpecimen,
  "course-cover": CourseCoverSpecimen,
  cover: CoverSpecimen,
  "date-leaf": DateLeafSpecimen,
  duel: DuelSpecimen,
  "duel-header": DuelHeaderSpecimen,
  "duel-intro": DuelIntroSpecimen,
  energy: EnergySpecimen,
  explain: ExplainSpecimen,
  "gain-meter": GainMeterSpecimen,
  ground: GroundSpecimen,
  learn: LearnSpecimen,
  "lesson-picture": LessonPictureSpecimen,
  "limit-row": LimitRowSpecimen,
  "people-meter": PeopleMeterSpecimen,
  "person-face": PersonFaceSpecimen,
  "picture-card": PictureCardSpecimen,
  "picture-row": PictureRowSpecimen,
  road: RoadSpecimen,
  "second-choice": SecondChoiceSpecimen,
  "stage-end": StageEndSpecimen,
  "stage-lesson": StageLessonSpecimen,
  "stage-list": StageListSpecimen,
  stickers: StickersSpecimen,
  stops: StopsSpecimen,
  story: StorySpecimen,
  "up-next": UpNextSpecimen,
  "verdict-bar": VerdictBarSpecimen,
} satisfies Record<KitPieceId, Specimen>;

const BY_ID: Readonly<Record<string, Specimen | undefined>> = SPECIMENS;

export function KitSpecimen({ piece, state }: { piece: string; state: string }) {
  const Specimen = BY_ID[piece];
  return Specimen ? <Specimen state={state} /> : null;
}
