import { type SchoolArea } from "./areas";

/** Every read is tagged with its area and its school's roles, which decide who may see it. */
export function getSchoolTag({ area, schoolId }: { area: SchoolArea; schoolId: string }): string {
  return `school:${schoolId}:${area}`;
}
