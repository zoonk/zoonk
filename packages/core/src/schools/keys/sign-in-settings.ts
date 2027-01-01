import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { findPlace } from "../places/find-place";
import { isGrownUp } from "../places/grown-ups";
import { localizedSchema } from "../places/place-schema";
import { holdRoles } from "../roles/role-rules";
import { getLastPictureGrade, listSchoolGrades } from "./grade-way";

const gradeSchema = z.object({ key: z.string(), name: localizedSchema });

/** How students sign in here: which grades tap pictures. */
export const seeSignInSettings = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeSignInSettings",
  output: z.object({
    /** None at a university, where nobody is young enough to tap pictures. */
    grades: z.array(gradeSchema),
    languages: z.array(z.string()),
    /** The last grade that taps pictures. Null when every grade types its card's code. */
    picturesUpTo: z.string().nullable(),
  }),
  run: async ({ school }) => ({
    grades: listSchoolGrades(school).filter((grade) => !isGrownUp(grade)),
    languages: findPlace({ changes: school.settings.place, code: school.place }).languages,
    picturesUpTo: getLastPictureGrade(school),
  }),
  target: ({ schoolId }) => ({ school: schoolId }),
});

export const changeSignInSettings = defineSchoolChange({
  alsoChanges: ["keys"],
  area: "settings",
  input: z.strictObject({ picturesUpTo: z.string().nullable(), schoolId: uuidSchema() }),
  name: "changeSignInSettings",
  output: z.object({}),
  run: async ({ db, school }, { picturesUpTo }) => {
    const { settings } = await holdRoles({ db, school });
    const grades = listSchoolGrades(school).map(({ key }) => key);

    const isKnown = picturesUpTo === null || grades.includes(picturesUpTo);

    if (!isKnown) {
      return refuse("notFound");
    }

    await db
      .update(tables.schools)
      .set({ settings: { ...settings, picturesUpTo } })
      .where(eq(tables.schools.id, school.id))
      .returning({ id: tables.schools.id })
      .then(foundRow);

    return {
      after: { picturesUpTo },
      before: { picturesUpTo: getLastPictureGrade(school) },
      output: {},
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
