import { type SchoolCapability } from "./access/define-school-capability";
import { heardInPerson } from "./reading/heard-in-person";
import { finishReading, seeReadAloud, seeReadingPlace, startReading } from "./reading/read-aloud";
import { seeClassReading } from "./reading/see-class-reading";
import { saveStage, setStagePhoto, showStages } from "./writing/check-stage";
import { seePhotoToRead } from "./writing/read-photo";
import { seeClassStages } from "./writing/see-class-stages";
import { seeClassWriting } from "./writing/see-class-writing";
import { seeRubrics } from "./writing/see-rubrics";
import { seeShownWriting, seeWritingRoad } from "./writing/see-writing-road";

/** Writing, and reading aloud. */
export const WRITING_CAPABILITIES: readonly SchoolCapability[] = [
  finishReading,
  heardInPerson,
  saveStage,
  seeClassReading,
  seeClassStages,
  seeClassWriting,
  seePhotoToRead,
  seeReadAloud,
  seeReadingPlace,
  seeRubrics,
  seeShownWriting,
  seeWritingRoad,
  setStagePhoto,
  showStages,
  startReading,
];
