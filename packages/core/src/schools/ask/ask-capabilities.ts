import { type SchoolCapability } from "../access/define-school-capability";
import { countAttendanceBy } from "./count-attendance-by";
import { countStudentsBy } from "./count-students-by";
import { exportAnswer } from "./export-answer";
import { findPeople } from "./find-people";
import { listClassNames } from "./list-class-names";
import { seeOwnResults } from "./see-own-results";

/** What the search box on every page finds, and what a question about the school counts. */
export const ASK_CAPABILITIES = [
  countAttendanceBy,
  countStudentsBy,
  exportAnswer,
  findPeople,
  listClassNames,
  seeOwnResults,
] as const satisfies readonly SchoolCapability[];
