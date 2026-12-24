import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { findPlace } from "../places/find-place";
import { localizedSchema } from "../places/place-schema";
import { holdRoles, liveRole } from "../roles/role-rules";
import { getLastPictureGrade, listSchoolGrades } from "./grade-way";
import { toFullName } from "./key-students";

const HELPERS = 2;
const helpersSchema = z.array(uuidSchema()).max(HELPERS);
const gradeSchema = z.object({ key: z.string(), name: localizedSchema });
const staffSchema = z.object({ id: z.string(), name: z.string() });

/** How students sign in here: who answers when one asks for help, and which grades tap pictures. */
export const seeSignInSettings = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeSignInSettings",
  output: z.object({
    grades: z.array(gradeSchema),
    helpers: z.array(z.string()),
    languages: z.array(z.string()),
    /** The last grade that taps pictures. Null when every grade types its card's code. */
    picturesUpTo: z.string().nullable(),
    staff: z.array(staffSchema),
  }),
  run: async ({ db, now, school }) => {
    const people = await db.schoolPerson.findMany({
      orderBy: { searchName: "asc" },
      select: { calledName: true, familyName: true, givenName: true, id: true },
      where: { mergedIntoId: null, roles: { some: liveRole(now) } },
    });

    const known = new Set(people.map(({ id }) => id));

    return {
      grades: listSchoolGrades(school),
      helpers: school.settings.helpers.filter((id) => known.has(id)),
      languages: findPlace({ changes: school.settings.place, code: school.place }).languages,
      picturesUpTo: getLastPictureGrade(school),
      staff: people.map((person) => ({ id: person.id, name: toFullName(person) })),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

export const changeSignInSettings = defineSchoolChange({
  alsoChanges: ["keys"],
  area: "settings",
  input: z.strictObject({
    helpers: helpersSchema,
    picturesUpTo: z.string().nullable(),
    schoolId: uuidSchema(),
  }),
  name: "changeSignInSettings",
  output: z.object({}),
  run: async ({ db, now, school }, { helpers, picturesUpTo }) => {
    const { settings } = await holdRoles({ db, school });
    const grades = listSchoolGrades(school).map(({ key }) => key);

    const people = await db.schoolPerson.findMany({
      select: { calledName: true, familyName: true, givenName: true, id: true },
      where: { id: { in: helpers }, mergedIntoId: null, roles: { some: liveRole(now) } },
    });

    const isKnown = picturesUpTo === null || grades.includes(picturesUpTo);

    if (people.length !== helpers.length || !isKnown) {
      return refuse("notFound");
    }

    await db.school.update({
      data: { settings: { ...settings, helpers, picturesUpTo } },
      where: { id: school.id },
    });

    return {
      after: { helpers: people.map((person) => toFullName(person)), picturesUpTo },
      before: { picturesUpTo: getLastPictureGrade(school) },
      output: {},
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
