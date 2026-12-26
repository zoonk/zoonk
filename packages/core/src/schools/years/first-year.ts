import "server-only";
import { type SchoolYear, foundRow, tables } from "@zoonk/db";
import { daysBetweenIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { openYear } from "../places/open-year";
import { type YearRules } from "../places/year-schema";
import { pickCurrentYear } from "./current-year";
import { followPlaceCurricula } from "./place-curricula";
import { nameYear } from "./saved-year";

/** A school that joins with less than this left is getting ready for the next one. */
const DAYS_WORTH_OPENING = 30;

/**
 * The year somebody typed the dates of, else the one running on a day by the place's usual dates or the next
 * one. In a year's last weeks a whole school gets the next, and a teacher alone tries it with today's class.
 */
export function findYearFor({
  day,
  kind,
  place,
  settings,
}: Pick<SchoolFacts, "kind" | "place" | "settings"> & { day: string }): YearRules | null {
  const thisYear = Number(day.split("-", 1)[0]);

  const { firstYear } = settings;
  const possible = firstYear ? [firstYear] : [thisYear - 1, thisYear, thisYear + 1];

  const years = possible.flatMap((year) => {
    const opened = openYear({ changes: settings.place, code: place, year });
    return opened.ok ? [opened.rules] : [];
  });

  const [first, second] = firstYear ? years : years.filter(({ ends }) => ends >= day);

  const isEnding =
    first &&
    !firstYear &&
    kind !== "solo" &&
    first.starts <= day &&
    daysBetweenIsoDays({ from: day, to: first.ends }) < DAYS_WORTH_OPENING;

  return (isEnding ? second : null) ?? first ?? null;
}

/**
 * A new school's first year, open from the start by its place's own rules. Asked twice, it's the one that's
 * already there.
 */
async function makeFirstYear({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<string> {
  const { kind, place, settings, timeZone } = school;

  // A school whose every year is closed makes its next one from the last, never a first one again.
  if ((await db.$count(tables.schoolYears)) > 0) {
    return refuse("yearClosed");
  }

  const rules = findYearFor({ day: getIsoDay({ now, timeZone }), kind, place, settings });

  if (!rules) {
    return refuse("rules");
  }

  const name = nameYear(rules);
  const filled = await followPlaceCurricula(db, rules);

  await db
    .insert(tables.schoolYears)
    .values({
      endsOn: new Date(rules.ends),
      name,
      rules: filled,
      startsOn: new Date(rules.starts),
      state: "open",
    })
    .onConflictDoNothing();

  const { id } = foundRow(
    await db.query.schoolYears.findFirst({ columns: { id: true }, where: { name } }),
  );

  return id;
}

/** The year a school is in, or getting ready for. A new school's is made the first time something needs one. */
export async function findOrOpenYear({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<Omit<SchoolYear, "rules">> {
  const years = await db.query.schoolYears.findMany({
    columns: { rules: false },
    where: { state: { ne: "closed" } },
  });

  const day = getSchoolDay({ now, timeZone: school.timeZone });

  return (
    pickCurrentYear({ day, years }) ??
    db.query.schoolYears
      .findFirst({
        columns: { rules: false },
        where: { id: await makeFirstYear({ db, now, school }) },
      })
      .then(foundRow)
  );
}
