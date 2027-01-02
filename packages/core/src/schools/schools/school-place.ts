import { type SchoolFacts } from "../access/school-facts";
import { type Place, findPlace } from "../places/find-place";

/** The school's own place: its country's rules, with what this school decided for itself on top. */
export function findSchoolPlace({
  place,
  settings,
}: Pick<SchoolFacts, "place" | "settings">): Place {
  return findPlace({ changes: settings.place, code: place });
}
