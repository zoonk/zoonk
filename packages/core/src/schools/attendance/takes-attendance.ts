import { checkOpen } from "../access/check-open";
import { type SchoolFacts } from "../access/school-facts";

/** A school may take attendance another way, and then nobody waits for it here. */
export function takesAttendance(school: SchoolFacts): boolean {
  return checkOpen(school, { action: "see", area: "attendance" }) !== "absent";
}
