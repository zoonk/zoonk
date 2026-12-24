import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead, refuse } from "../access/define-school-capability";
import { getSchoolDay, openOn } from "../access/school-day";
import { readAttendanceCounts } from "../attendance/count-attendance";
import { toDay } from "../day/day-date";
import { getFullName } from "../day/shown-name";
import { listPersonIds } from "../people/person-ids";
import { getAttendanceShare } from "../places/attendance";
import { findPlace } from "../places/find-place";
import { localizedSchema } from "../places/place-schema";
import { getWords } from "../places/place-words";
import { yearRulesSchema } from "../places/year-schema";
import { findSchoolPlace } from "../schools/school-place";
import { TALKS } from "./talk-reasons";

/**
 * The letter the place's law asks for about a student who missed too much, ready to sign: how much they missed
 * and what the school did about it. A person reads it, prints it and takes it. Nothing here sends it.
 */
export const seeAbsenceNotice = defineSchoolRead({
  area: "care",
  // It leaves the school, so it's for whoever may decide that and not for whoever may only read the list.
  forChangers: true,
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seeAbsenceNotice",
  output: z.object({
    absences: z.object({ label: z.string(), value: z.int() }),
    /** The adults who answer for the child, for whoever may see them here. */
    adults: z.object({ label: z.string(), names: z.array(z.string()) }),
    attendance: z.object({ label: z.string(), value: z.number().nullable() }),
    birthDate: z.iso.date().nullable(),
    className: z.string(),
    /** What the team agreed about it, first to last. */
    done: z.object({ label: localizedSchema, steps: z.array(z.string()) }),
    grade: localizedSchema.nullable(),
    language: z.string(),
    law: z.string(),
    name: z.string(),
    place: z.string(),
    schoolName: z.string(),
    signs: z.string(),
    title: localizedSchema,
    to: localizedSchema,
    today: z.iso.date(),
  }),
  run: async ({ db, may, now, school }, { personId }) => {
    const place = findPlace({ changes: school.settings.place, code: school.place });
    const { absenceNotice } = place;

    const enrollment = await db.enrollment.findFirst({
      include: { person: true, schoolClass: { include: { year: true } } },
      where: { AND: openOn({ now, schools: [school] }), kind: "main", personId },
    });

    if (!absenceNotice || !enrollment) {
      return refuse("noNotice");
    }

    const { gradeKey, person, schoolClass } = enrollment;
    const rules = yearRulesSchema.parse(schoolClass.year.rules);
    const [language = "en"] = place.languages;
    const words = getWords({ language, place: findSchoolPlace(school) });

    const places = await db.enrollment.findMany({
      select: { classId: true, id: true },
      where: { personId, schoolClass: { yearId: schoolClass.year.id } },
    });

    const counts = await readAttendanceCounts({
      classIds: places.map(({ classId }) => classId),
      db,
      rules,
    });

    const own = places.flatMap(({ id }) => counts.get(id)?.all ?? []);

    const sum = (key: "excused" | "expected" | "late" | "leftOut" | "unexcused") =>
      own.reduce((total, count) => total + count[key], 0);

    const adults = may("see", "contacts")
      ? await db.guardian.findMany({
          include: { adult: true },
          orderBy: { createdAt: "asc" },
          where: { childId: { in: await listPersonIds(db, personId) } },
        })
      : [];

    const talks = await db.concern.findMany({
      orderBy: { createdAt: "asc" },
      where: { nextStep: { not: null }, personId, why: { in: TALKS } },
    });

    return {
      absences: { label: words.absences, value: sum("excused") + sum("unexcused") },
      adults: { label: words.guardian, names: adults.map(({ adult }) => getFullName(adult)) },
      attendance: {
        label: words.attendance,
        value: getAttendanceShare({
          excused: sum("excused"),
          expected: sum("expected"),
          late: sum("late"),
          leftOut: sum("leftOut"),
          unexcused: sum("unexcused"),
        }),
      },
      birthDate: person.birthDate && toDay(person.birthDate),
      className: schoolClass.name,
      done: {
        label: absenceNotice.done,
        steps: [...new Set(talks.flatMap(({ nextStep }) => nextStep ?? []))],
      },
      grade:
        rules.stages.flatMap(({ grades }) => grades).find(({ key }) => key === gradeKey)?.name ??
        null,
      language,
      law: absenceNotice.law,
      name: getFullName(person),
      place: school.place,
      schoolName: school.name,
      signs: words.principal,
      title: absenceNotice.title,
      to: absenceNotice.to,
      today: toDay(getSchoolDay({ now, timeZone: school.timeZone })),
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
