import { type SchoolArea } from "./areas";

/** What one student sees of their own work. */
export function getOwnWorkTag(personId: string): string {
  return `school-person:${personId}`;
}

/** Every read is tagged with its area and its school's roles, which decide who may see it. */
export function getSchoolTag({ area, schoolId }: { area: SchoolArea; schoolId: string }): string {
  return `school:${schoolId}:${area}`;
}
