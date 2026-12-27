import { type SchoolCapability } from "../access/define-school-capability";
import { addTownSchools } from "./add-schools";
import { answerTown } from "./answer-town";
import { findTownSchools } from "./find-schools";
import { inviteTownLeader } from "./invite-leaders";
import { endTownSchool, leaveTown } from "./leave-town";
import { letSchoolIn } from "./let-school-in";
import { listTownSchools } from "./list-town-schools";
import { seeTown } from "./see-town";
import { seeTownSchool } from "./see-town-school";
import { seeTownStart } from "./town-start";

/** What a town's office reads of its schools, how they come in to it, and what a school says to a town. */
export const TOWN_CAPABILITIES = [
  addTownSchools,
  answerTown,
  endTownSchool,
  findTownSchools,
  inviteTownLeader,
  leaveTown,
  letSchoolIn,
  listTownSchools,
  seeTown,
  seeTownSchool,
  seeTownStart,
] as const satisfies readonly SchoolCapability[];
