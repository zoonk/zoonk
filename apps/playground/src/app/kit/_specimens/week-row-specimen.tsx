"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { WeekDaysRow } from "@zoonk/learn/_components/week-days-row";
import {
  WEEK_DAY_CLASS,
  WEEK_ROW_CLASS,
  WeekDayLetter,
  WeekDayRing,
} from "@zoonk/learn/_components/week-row";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { isoDateToUtc } from "@zoonk/utils/date-format";
import { ADAPTERS } from "../../design/moments/celebration-specimens";
import { TODAY_WEEK } from "./next-fixtures";
import { SectionLabel, SpecimenPage } from "./specimen-page";

/** Each day from Monday: `x` studied, `.` not; today is the letter's uppercase or `o`. */
const SHOTS: Readonly<Record<string, string>> = {
  back: "....o..",
  every: "xxxxxxX",
  first: "..X....",
  some: "xx.xo..",
};

const DATES = TODAY_WEEK.days.map((day) => day.date);

/** The row, and the week its sheet opens on: the same days as rings a learner can read one by one. */
export function WeekRowSpecimen({ state }: { state: string }) {
  const shot = SHOTS[state] ?? "xx.xo..";
  const days = DATES.map((date, index) => ({ date, studied: /x/iu.test(shot.charAt(index)) }));
  const today = DATES[shot.search(/[Xo]/u)] ?? TODAY_WEEK.today;

  const week = (
    <ol className={WEEK_ROW_CLASS}>
      {days.map((day) => (
        <li className={WEEK_DAY_CLASS} key={day.date}>
          <WeekDayRing isToday={day.date === today} studied={day.studied} />
          <WeekDayLetter date={isoDateToUtc(day.date)} isToday={day.date === today} />
        </li>
      ))}
    </ol>
  );

  return (
    <LearnProvider adapters={ADAPTERS}>
      <SpecimenPage>
        <ListGroup>
          <WeekDaysRow days={days} today={today}>
            {week}
          </WeekDaysRow>
        </ListGroup>
        <SectionLabel>Its sheet&apos;s week</SectionLabel>
        {week}
      </SpecimenPage>
    </LearnProvider>
  );
}
