import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { type SchoolReach } from "../access/reach";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { type TaughtSubject } from "../day/taught-subjects";
import { type Localized, localizedSchema } from "../places/place-schema";
import { readTestRules } from "./test-rules";

export const roundTestToGiveSchema = z
  .object({
    assignmentId: z.string(),
    className: z.string(),
    languages: z.array(z.string()),
    /** The last day of the class's to give it on. */
    lastDay: z.iso.date(),
    schoolId: z.string(),
    subjectName: localizedSchema.nullable(),
    title: z.string(),
  })
  .meta({ id: "RoundTestToGive" });

export type RoundTestToGive = z.output<typeof roundTestToGiveSchema>;

function nameOf({ rules, subject: { subjectKey } }: TaughtSubject): Localized | null {
  return rules.subjects.find(({ key }) => key === subjectKey)?.name ?? null;
}

/** Tests a town's or the school's office gave to somebody's classes, which still wait for how and when, the soonest first. */
export async function listRoundTests({
  now,
  reach,
  schools,
  taught,
}: {
  now: Date;
  reach: SchoolReach;
  schools: readonly SchoolFacts[];
  taught: readonly TaughtSubject[];
}): Promise<RoundTestToGive[]> {
  const own = new Map(
    taught.flatMap((one) => (one.mayCheck ? [[one.subject.id, one] as const] : [])),
  );

  if (own.size === 0) {
    return [];
  }

  const rows = await reach.assignments.findMany({
    columns: { classSubjectId: true, id: true, rules: true, schoolId: true, title: true },
    where: {
      classSubjectId: { in: [...own.keys()] },
      givenById: { isNull: true },
      roundTestId: { isNotNull: true },
    },
  });

  const zoneOf = new Map(schools.map(({ id, timeZone }) => [id, timeZone]));

  return rows
    .flatMap(({ classSubjectId, id, rules, schoolId, title }) => {
      const { round } = readTestRules(rules);
      const subject = own.get(classSubjectId);
      const timeZone = zoneOf.get(schoolId) ?? "UTC";

      return round && subject && round.lastDay >= toIsoDay(getSchoolDay({ now, timeZone }))
        ? [
            {
              assignmentId: id,
              className: subject.className,
              languages: subject.rules.languages,
              lastDay: round.lastDay,
              schoolId,
              subjectName: nameOf(subject),
              title: title ?? "",
            },
          ]
        : [];
    })
    .toSorted(
      (a, b) =>
        a.lastDay.localeCompare(b.lastDay) ||
        a.className.localeCompare(b.className, undefined, { numeric: true }),
    );
}
