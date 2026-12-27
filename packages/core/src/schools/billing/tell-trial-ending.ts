import "server-only";
import { sendSchoolTrialEnding } from "@zoonk/auth/school-emails";
import { db } from "@zoonk/db";
import { addIsoDays, getIsoDay, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { takeTry } from "../access/daily-tries";
import { readSchoolFacts } from "../access/school-facts";
import { countStudentsNow } from "../people/count-students";
import { findPlace } from "../places/find-place";
import { getSchoolsApp } from "../schools-app";
import { findPrices, getPriceCurrency, quoteMonth } from "./prices";
import { readPrices } from "./read-prices";

const NOTICE_DAYS = 7;
const TELL_AGAIN_MS = 30 * MS_PER_DAY;

type Ending = { email: string; endsOn: string; id: string; schoolId: string };

/** Trials with a week left or less, by the day's date anywhere. */
export async function listEndingTrials(): Promise<Ending[]> {
  const today = getIsoDay({ now: new Date(), timeZone: "UTC" });

  const trials = await db.query.organizationContracts.findMany({
    columns: { contactEmail: true, endsOn: true, id: true, organizationId: true },
    orderBy: { id: "asc" },
    where: {
      contactEmail: { isNotNull: true },
      endsOn: {
        gte: parseIsoDay(today),
        lt: parseIsoDay(addIsoDays({ day: today, days: NOTICE_DAYS })),
      },
      organizationId: { isNotNull: true },
      price: { isNull: true },
      product: "schools",
      state: "agreed",
    },
  });

  return trials.flatMap(({ contactEmail: email, endsOn, id, organizationId: schoolId }) =>
    email && endsOn && schoolId ? [{ email, endsOn: toIsoDay(endsOn), id, schoolId }] : [],
  );
}

/**
 * Whoever opened a school hears once that its trial is about to end, with what each plan costs. Nobody who picked
 * one already: a card says its first payment itself. A longer trial is told of again, near its new end.
 */
export async function tellTrialEnding({ email, endsOn, id, schoolId }: Ending): Promise<void> {
  const school = await readSchoolFacts(schoolId);

  if (
    !school ||
    school.kind === "network" ||
    school.plan.state !== "active" ||
    !school.plan.isTrial ||
    school.plan.isCard ||
    school.plan.nextStartsAt
  ) {
    return;
  }

  const { place } = school;
  const students = await countStudentsNow(schoolId);
  // Before it's told, so Stripe not answering leaves it for another time.
  const prices = findPrices(await readPrices(), getPriceCurrency(place));
  const only = quoteMonth({ plan: "school", prices, students });
  const all = quoteMonth({ plan: "schoolAndLessons", prices, students });
  const key = `school-trial-ending:${id}:${endsOn}`;

  if (!(await takeTry({ key, lastsMs: TELL_AGAIN_MS, limit: 1 }))) {
    return;
  }

  const { error } = await safeAsync(() =>
    sendSchoolTrialEnding({
      email,
      language: findPlace({ code: place }).languages[0] ?? DEFAULT_LOCALE,
      on: parseIsoDay(endsOn),
      prices: { currency: only.currency, school: only.amount, schoolAndLessons: all.amount },
      school: school.name,
      students: only.students,
      url: new URL("/settings/contract", getSchoolsApp()).toString(),
    }),
  );

  if (error) {
    reportFailure("A school wasn't told that its trial is ending", { error, key: schoolId });
  }
}
