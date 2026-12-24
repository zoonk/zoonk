import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { listStudentPlaces } from "../people/count-students";

/** How many students there are, by class or grade. */
export const countStudentsBy = defineSchoolRead({
  area: "people",
  input: z.strictObject({
    by: z.enum(["class", "grade", "whole"]),
    /** One class, for whoever has no more. */
    classId: uuidSchema().nullable(),
    /** Only these, or every class when there are none. */
    classIds: z.array(uuidSchema()),
    gradeKeys: z.array(z.string()),
    schoolId: uuidSchema(),
  }),
  name: "countStudentsBy",
  notOnPhone: "step",
  output: z.object({ parts: z.array(z.object({ key: z.string(), students: z.int() })) }),
  run: async ({ db, now, school }, { by, classId, classIds, gradeKeys }) => {
    const inClasses = new Set(classId ? [classId] : classIds);
    const places = await listStudentPlaces(db, { now, school });

    const asked = places.filter(
      (place) =>
        (inClasses.size === 0 || inClasses.has(place.classId)) &&
        (gradeKeys.length === 0 || gradeKeys.includes(place.gradeKey)),
    );

    const keyOf = { class: "classId", grade: "gradeKey" } as const;

    const parts = Map.groupBy(asked, (place) => (by === "whole" ? by : place[keyOf[by]]));

    return {
      parts: [...parts].map(([key, own]) => ({
        key,
        students: new Set(own.map(({ personId }) => personId)).size,
      })),
    };
  },
  target: ({ classId, schoolId }) => (classId ? { class: classId } : { school: schoolId }),
});
