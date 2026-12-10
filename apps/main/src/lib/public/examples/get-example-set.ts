import { getCourseExamDaysByRoute } from "@zoonk/core/catalog/course-exam-days-by-route";
import { addIsoDays, daysBetweenIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { type SupportedLocale, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { logWarning } from "@zoonk/utils/logger";
import { unstable_rethrow } from "next/navigation";
import { lang } from "next/root-params";
import { type DatedExamExample, type ExampleSet } from "./example-set";
import { getLocaleExampleSet } from "./locale-example-sets";
import { getNextSitting } from "./next-sitting";

export async function getExampleSet(): Promise<ExampleSet> {
  return getLocaleExampleSet(getSupportedLocaleFromLanguage(await lang()));
}

/** Noon UTC is the same day in every time zone. */
function exampleDay(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00Z`);
}

type ExampleDays = { examDay: string | null; today: string };

/** A sitting days away makes a poor example ("the SAT in December" with four days left), so the example starts three weeks out. */
const EXAMPLE_LEAD_DAYS = 21;

function getEarliestExampleDay(today: string): string {
  return addIsoDays({ day: today, days: EXAMPLE_LEAD_DAYS });
}

/** Cached so the page stays prerendered; the default cache lifetime works it out again soon after the day changes. */
async function getCachedExampleDays({
  course,
  timeZone,
}: Pick<DatedExamExample, "course" | "timeZone">): Promise<ExampleDays> {
  "use cache";

  const found = course ? await getCourseExamDaysByRoute(course) : null;

  const today = getIsoDay({ now: new Date(), timeZone: found?.timeZone ?? timeZone });
  const earliest = getEarliestExampleDay(today);

  return { examDay: found?.days.find((day) => day >= earliest) ?? null, today };
}

async function getExampleDays({ course, timeZone }: DatedExamExample): Promise<ExampleDays> {
  try {
    return await getCachedExampleDays({ course, timeZone });
  } catch (error) {
    // Next's own signals (a prerender's interrupted request) must keep propagating.
    unstable_rethrow(error);
    logWarning("Landing example days failed; using the example's own sittings", error);

    return getCachedExampleDays({ timeZone });
  }
}

async function getExampleExamDay(exam: DatedExamExample): Promise<Date> {
  const { examDay, today } = await getExampleDays(exam);

  // `getNextSitting` takes the first sitting after the day it's given.
  const dayBefore = addIsoDays({ day: getEarliestExampleDay(today), days: -1 });

  return exampleDay(examDay ?? getNextSitting({ sittings: exam.sittings, today: dayBefore }));
}

export type ExampleExamDate = { daysLeft: number; isoDate: string };

/** Takes the locale, so the home share card, which can't read root params, uses it too. */
export async function getLocaleExampleExamDate(
  locale: SupportedLocale,
): Promise<ExampleExamDate | null> {
  const { exam } = getLocaleExampleSet(locale);

  if (!("sittings" in exam)) {
    return null;
  }

  const { today } = await getExampleDays(exam);
  const examDay = await getExampleExamDay(exam);
  const isoDate = examDay.toISOString().slice(0, "YYYY-MM-DD".length);

  return { daysLeft: daysBetweenIsoDays({ from: today, to: isoDate }), isoDate };
}

export async function getExampleExamDate(): Promise<ExampleExamDate | null> {
  return getLocaleExampleExamDate(getSupportedLocaleFromLanguage(await lang()));
}
