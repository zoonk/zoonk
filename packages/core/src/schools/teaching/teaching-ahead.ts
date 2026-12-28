import "server-only";
import { askSchool } from "../access/run-school-capability";
import { MOST_AHEAD } from "../day/most-ahead";
import { listTeaching } from "./list-teaching";

/** What somebody teaches from today on, read once for everything on a page that starts from it. */
export async function getTeachingAhead({ classId }: { classId?: string } = {}) {
  "use cache: private";

  return askSchool(listTeaching, { classId, range: { days: MOST_AHEAD, kind: "ahead" } });
}
