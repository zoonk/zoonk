import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { findFirstYear, nameYear } from "./first-year";

/** The school's open year, made from its place's rules the first time something needs one. */
export async function findOrOpenYear({
  db,
  now,
  school: { place, settings, timeZone },
}: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<{ id: string; startsOn: Date }> {
  const select = { id: true, startsOn: true } as const;
  const open = { orderBy: { startsOn: "desc" }, select, where: { state: "open" } } as const;
  const known = await db.schoolYear.findFirst(open);

  if (known) {
    return known;
  }

  const today = getSchoolDay({ now, timeZone }).toISOString().slice(0, 10);
  const rules = findFirstYear({ changes: settings.place, place, today });

  await db.schoolYear.createMany({
    data: {
      endsOn: new Date(rules.ends),
      name: nameYear(rules),
      rules,
      startsOn: new Date(rules.starts),
      state: "open",
    },
    skipDuplicates: true,
  });

  return db.schoolYear.findFirstOrThrow(open);
}
