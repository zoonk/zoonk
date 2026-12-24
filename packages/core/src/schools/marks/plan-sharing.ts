import { addIsoDays } from "@zoonk/utils/calendar-day";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { z } from "zod";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { toDay } from "../day/day-date";
import { toInstant } from "../day/school-time";

/** Time to look at it, and to be the one who tells them. */
const HOURS_BEFORE_FAMILY = 2;

export type Sharing = { familySeesAt: Date; studentSeesAt: Date };

/** When a family sees what its child sees from this moment. */
export function getFamilyTime(studentSeesAt: Date): Date {
  return new Date(studentSeesAt.getTime() + HOURS_BEFORE_FAMILY * MS_PER_HOUR);
}

export const sharingSchema = z.object({
  familySeesAt: z.iso.datetime(),
  studentSeesAt: z.iso.datetime(),
});

export function showSharing(studentSeesAt: Date): z.output<typeof sharingSchema> {
  return {
    familySeesAt: getFamilyTime(studentSeesAt).toISOString(),
    studentSeesAt: studentSeesAt.toISOString(),
  };
}

export const shownSchema = sharingSchema.extend({ isOut: z.boolean() }).meta({ id: "SharedWhen" });

/** The same, and whether the first students see it already: from then on nobody can hold it back. */
export function showShown({
  now,
  studentSeesAt,
}: {
  now: Date;
  studentSeesAt: Date;
}): z.output<typeof shownSchema> {
  return { ...showSharing(studentSeesAt), isOut: studentSeesAt <= now };
}

/** The next calm hour by the school's own clock: today's, or tomorrow's once it has passed. */
export function planSharing({
  now,
  school: { settings, timeZone },
}: {
  now: Date;
  school: Pick<SchoolFacts, "settings" | "timeZone">;
}): Sharing {
  const today = toDay(getSchoolDay({ now, timeZone }));
  const at = (day: string) => toInstant({ day, time: settings.calmTime, timeZone });
  const isAhead = at(today) > now;
  const studentSeesAt = isAhead ? at(today) : at(addIsoDays({ day: today, days: 1 }));

  return { familySeesAt: getFamilyTime(studentSeesAt), studentSeesAt };
}
