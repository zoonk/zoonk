import { type SchoolFacts } from "../access/school-facts";
import { isForGrownUps } from "../places/grown-ups";

/** A university's students are grown-ups, and a teacher alone keeps first names: neither writes to a family. */
export function hasFamilies({ kind, settings }: Pick<SchoolFacts, "kind" | "settings">): boolean {
  return kind !== "solo" && !isForGrownUps(settings.place);
}
