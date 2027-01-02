import "server-only";
import { sendSchoolTrialEnding } from "@zoonk/auth/school-emails";
import { addDays, getIsoDay, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { readEveryContract } from "../../contracts/read-contracts";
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
  const now = new Date();
  const today = parseIsoDay(getIsoDay({ now, timeZone: "UTC" }));
  const until = addDays(today, NOTICE_DAYS);
  const contracts = await readEveryContract({ now, product: "schools" });

  return contracts.flatMap(
    ({ contactEmail: email, id, organizationId: schoolId, price, state, stopsOn }) =>
      email &&
      schoolId &&
      price === null &&
      state === "agreed" &&
      stopsOn &&
      stopsOn >= today &&
      stopsOn < until
        ? [{ email, endsOn: toIsoDay(stopsOn), id, schoolId }]
        : [],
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
