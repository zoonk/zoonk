import { type CurrentSchool } from "@/lib/current-school";
import { type SeenToday } from "@zoonk/core/schools/day/see-today";

/** Whoever works at a school with no class of their own: who runs it, its office, its counselor. */
export function leadsSchool({
  current: { school },
  today: { hasClasses },
}: {
  current: Pick<CurrentSchool, "school">;
  today: Pick<SeenToday, "hasClasses">;
}): boolean {
  return school.kind === "school" && !hasClasses;
}
