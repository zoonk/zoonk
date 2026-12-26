import { type SchoolCapability } from "./access/define-school-capability";
import { heardInPerson } from "./reading/heard-in-person";
import { finishReading, seeReadAloud, seeReadingPlace, startReading } from "./reading/read-aloud";
import { seeClassReading } from "./reading/see-class-reading";
import { seePhotoToRead } from "./writing/read-photo";
import { seeRubrics } from "./writing/see-rubrics";

/** Writing, and reading aloud. */
export const WRITING_CAPABILITIES: readonly SchoolCapability[] = [
  finishReading,
  heardInPerson,
  seeClassReading,
  seePhotoToRead,
  seeReadAloud,
  seeReadingPlace,
  seeRubrics,
  startReading,
];
