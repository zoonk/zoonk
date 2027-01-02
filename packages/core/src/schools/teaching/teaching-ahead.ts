import "server-only";
import { askSchool } from "../access/run-school-capability";
import { MOST_AHEAD } from "../day/most-ahead";
import { listTeaching } from "./list-teaching";

/** What somebody teaches from today on. */
export function askTeachingAhead({ classId }: { classId?: string } = {}) {
  return askSchool(listTeaching, { classId, range: { days: MOST_AHEAD, kind: "ahead" } });
}

/** The same, read once for everything on a page that starts from it. */
export async function getTeachingAhead(asked: { classId?: string } = {}) {
  "use cache: private";

  return askTeachingAhead(asked);
}
