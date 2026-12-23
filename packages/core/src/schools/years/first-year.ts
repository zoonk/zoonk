import "server-only";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { openYear } from "../places/open-year";
import { type YearRules } from "../places/year-schema";
import { followPlaceCurricula } from "./place-curricula";
import { nameYear } from "./saved-year";

/** The year running on a day by the place's usual dates, or the next one to start. */
export function findYearFor({
  day,
  place,
  settings,
}: Pick<SchoolFacts, "place" | "settings"> & { day: string }): YearRules | null {
  const thisYear = Number(day.split("-", 1)[0]);

  const years = [thisYear - 1, thisYear, thisYear + 1].flatMap((year) => {
    const opened = openYear({ changes: settings.place, code: place, year });
    return opened.ok ? [opened.rules] : [];
  });

  return years.find(({ ends }) => ends >= day) ?? null;
}

/**
 * A new school's first year, open from the start by its place's own rules. Asked twice, it's the one that's
 * already there.
 */
export async function makeFirstYear({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<string> {
  const { place, settings, timeZone } = school;

  const saved = await db.schoolYear.findFirst({
    orderBy: { startsOn: "desc" },
    select: { id: true },
  });

  if (saved) {
    return saved.id;
  }

  const rules = findYearFor({ day: getIsoDay({ now, timeZone }), place, settings });

  if (!rules) {
    return refuse("rules");
  }

  const name = nameYear(rules);
  const filled = await followPlaceCurricula(db, rules);

  await db.schoolYear.createMany({
    data: {
      endsOn: new Date(rules.ends),
      name,
      rules: filled,
      startsOn: new Date(rules.starts),
      state: "open",
    },
    skipDuplicates: true,
  });

  const { id } = await db.schoolYear.findFirstOrThrow({ select: { id: true }, where: { name } });
  return id;
}
