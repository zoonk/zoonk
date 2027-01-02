"use client";

import { getTimeOfDay } from "@/lib/school-clock";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate, formatTimeOfDay } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

/** When shared results come out, by the school's own clock, wherever the teacher is. */
export function useShownNote(timeZone: string, sharesWithFamilies = true) {
  const t = useExtracted();
  const locale = useAppLocale();

  const say = (moment: string) => {
    const isoDate = getIsoDay({ now: new Date(moment), timeZone });

    return [
      formatIsoDate({ isoDate, locale, role: "row", today: isoDate, weekday: true }),
      formatTimeOfDay({ locale, time: getTimeOfDay(moment, timeZone) }),
    ].join(" ");
  };

  return ({ familySeesAt, studentSeesAt }: { familySeesAt: string; studentSeesAt: string }) =>
    sharesWithFamilies
      ? t({
          description: "When a class's results come out. Each is a date with a time.",
          message: "Students see it {student}, families {family}",
          values: { family: say(familySeesAt), student: say(studentSeesAt) },
        })
      : t("Students see it {student}", { student: say(studentSeesAt) });
}
