import { type SchoolCapability } from "../access/define-school-capability";
import { listTownSchools } from "./list-town-schools";
import { seeTownSchool } from "./see-town-school";

/** What a town's office reads of its schools. */
export const TOWN_CAPABILITIES = [
  listTownSchools,
  seeTownSchool,
] as const satisfies readonly SchoolCapability[];
