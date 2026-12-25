import "server-only";
import { askSchool } from "../access/run-school-capability";
import { listTeaching } from "./list-teaching";

const DAYS_AHEAD = 28;

/** What somebody teaches from today on, read once for everything on a page that starts from it. */
export async function getTeachingAhead({ classId }: { classId?: string } = {}) {
  "use cache: private";

  return askSchool(listTeaching, { classId, range: { days: DAYS_AHEAD, kind: "ahead" } });
}
