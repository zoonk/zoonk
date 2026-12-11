import { getDateInTimeZone, isValidTimeZone } from "@zoonk/utils/time-zone";
import { examEditionSchema } from "../../library/exams/blueprint-contract";
import { addDays, fromIsoDate, toIsoDate } from "../../plans/path/plan-date";
import { findMeantExamDays } from "../kept-month";
import {
  type EditionExamDays,
  getExamEditionDays,
  readExamMonth,
  readExamYear,
} from "./exam-edition-days";
import { countSittingDays } from "./exam-sitting-days";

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
}): EditionExamDays {
  const from = toIsoDate(addDays(fromIsoDate(today), 1));

  const found = getExamEditionDays({
    edition: examEditionSchema.safeParse(edition).data ?? null,
    examMonth: readExamMonth(details),
    examYear: readExamYear(details),
    from,
    registrationFrom: today,
    sittingDays: countSittingDays(structure),
  });

  return {
    days: findMeantExamDays({ days: found.days, details, from, goalDate }),
    estimated: found.estimated,
  };
}
