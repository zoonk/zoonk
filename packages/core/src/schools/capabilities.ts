import { type SchoolCapability } from "./access/define-school-capability";
import { changeSchoolLook, seeSchoolLook } from "./schools/school-look";

/**
 * Everything a person can see or change in a school. The permission test runs over it, so one that isn't
 * here fails its own area's checks, and one without a case in `capability-cases.ts` fails there.
 */
export const SCHOOL_CAPABILITIES: readonly SchoolCapability[] = [changeSchoolLook, seeSchoolLook];
