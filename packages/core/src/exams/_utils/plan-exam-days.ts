import { addDays } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone, isValidTimeZone } from "@zoonk/utils/time-zone";
import { examEditionSchema } from "../../library/exams/blueprint-contract";
import { fromIsoDate, toIsoDate } from "../../plans/path/plan-date";
import { findMeantExamDays } from "../kept-month";
import { type EditionExamDays, getExamEditionDays } from "./exam-edition-days";
import { countSittingDays } from "./exam-sitting-days";
import { SITTING_CHOICES, hasSeveralSittings, listOpenSittings } from "./exam-sittings";
import { readExamMonth, readExamYear } from "./named-exam-time";

export function getExamCalendarDay({ edition, now }: { edition: unknown; now: Date }): {
  today: string;
  timeZone: string;
} {
  const storedTimeZone = examEditionSchema.safeParse(edition).data?.timeZone;
  const timeZone = storedTimeZone && isValidTimeZone(storedTimeZone) ? storedTimeZone : "UTC";

  return { timeZone, today: toIsoDate(getDateInTimeZone({ date: now, timeZone })) };
}

export function getPlanExamDays({
  blueprint: { edition, structure },
  details,
  goalDate,
  today,
}: {
  blueprint: { edition: unknown; structure: unknown };
  details: unknown;
  goalDate: string | null;
  today: string;
}): EditionExamDays & { choices: string[] } {
  const from = toIsoDate(addDays(fromIsoDate(today), 1));

  const found = getExamEditionDays({
    edition: examEditionSchema.safeParse(edition).data ?? null,
    examMonth: readExamMonth(details),
    examYear: readExamYear(details),
    from,
    goalDate,
    registrationFrom: today,
    sittingDays: countSittingDays(structure),
  });

  const choices = hasSeveralSittings(found.days)
    ? listOpenSittings({ count: SITTING_CHOICES, days: found.days, from }).map((day) => day.date)
    : [];

  return {
    choices,
    days: findMeantExamDays({ days: found.days, details, from, goalDate }),
    estimated: found.estimated,
  };
}
