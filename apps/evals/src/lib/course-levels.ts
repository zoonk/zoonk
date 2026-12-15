import { CourseLevel } from "@zoonk/db";

const BANDS: readonly CourseLevel[] = Object.values(CourseLevel);

export function isAboveBand({ level, max }: { level: CourseLevel; max: CourseLevel }): boolean {
  return BANDS.indexOf(level) > BANDS.indexOf(max);
}
