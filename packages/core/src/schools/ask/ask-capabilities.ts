import { type SchoolCapability } from "../access/define-school-capability";
import { findPeople } from "./find-people";
import { listClassNames } from "./list-class-names";

/** What the search box on every page finds. */
export const ASK_CAPABILITIES = [
  findPeople,
  listClassNames,
] as const satisfies readonly SchoolCapability[];
