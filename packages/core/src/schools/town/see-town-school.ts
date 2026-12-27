import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { byClassName } from "../classes/class-order";
import { getFullName } from "../day/shown-name";
import { localizedSchema } from "../places/place-schema";
import { listShown } from "../results/small-groups";
import { liveRole } from "../roles/role-rules";
import { findSchoolPlace } from "../schools/school-place";
import { LEADER_ROLES } from "../staff/leaders";
import { countHere, countStudents, findLateStarts } from "./count-schools";
import {
  cameSchema,
  hideFew,
  showCame,
  takesAttendance,
  townSchoolSchema,
} from "./list-town-schools";

export const oneSchoolSchema = townSchoolSchema.omit({ start: true }).extend({
  asOf: z.iso.datetime(),
  classes: z.array(
    z.object({
      gradeKeys: z.array(z.string()),
      /** Null while the class didn't say, for a handful of students, and where it would give a small class away. */
      here: cameSchema.nullable(),
      id: z.string(),
      name: z.string(),
      /** Null for fewer than five. */
      students: z.int().nullable(),
    }),
  ),
  grades: z.array(z.object({ key: z.string(), name: localizedSchema })),
  languages: z.array(z.string()),
  /** Classes that took attendance today. */
  counted: z.int(),
  /** Who runs it. Null for whoever may not see its people. */
  leaders: z
    .array(
      z.object({
        /** As their school wrote them. */
        email: z.string().nullable(),
        id: z.string(),
        /** False for somebody who was invited and never signed in. */
        isIn: z.boolean(),
        name: z.string(),
        phone: z.string().nullable(),
      }),
    )
    .nullable(),
});

export type SeenTownSchool = z.output<typeof oneSchoolSchema>;

/**
 * One school of a town, for its office: who runs it, its classes and today, and no student. Null for one that
 * isn't its. How many came is counted, so it isn't `attendance`, whose reads name who didn't.
 */
export const seeTownSchool = defineSchoolList({
  area: "classes",
  from: ({ schoolId }) => ({ town: schoolId }),
  input: z.strictObject({
    insideId: uuidSchema().describe("One of the town's schools"),
    schoolId: uuidSchema().describe("The town's"),
  }),
  name: "seeTownSchool",
  output: oneSchoolSchema.nullable(),
  run: async ({ maySee, now, reach, schools, wholeIds }, { insideId, schoolId: townId }) => {
    const school = schools.find(({ id }) => id === insideId && id !== townId);

    if (!school || !wholeIds.includes(insideId)) {
      return null;
    }

    const counting = { now, reach, schools: [school] };
    const taking = takesAttendance(school) ? [school] : [];
    const everyday = { ...counting, schools: taking };

    const [bySchool, byClass, came, cameByClass, leaders, classes] = await Promise.all([
      countStudents({ ...counting, by: "schoolId" }),
      countStudents({ ...counting, by: "classId" }),
      countHere({ ...everyday, by: "schoolId" }),
      countHere({ ...everyday, by: "classId" }),
      maySee("people", insideId)
        ? reach.schoolPeople.findMany({
            orderBy: { searchName: "asc" },
            where: {
              mergedIntoId: { isNull: true },
              roles: { ...liveRole(now), reach: "school", role: LEADER_ROLES.school },
              schoolId: insideId,
            },
            with: {
              contacts: {
                columns: { address: true, channel: true },
                orderBy: { createdAt: "asc" },
                where: { stoppedAt: { isNull: true } },
              },
              logins: { columns: { id: true } },
            },
          })
        : null,
      reach.schoolClasses.findMany({
        columns: { gradeKeys: true, id: true, name: true },
        where: { schoolId: insideId, year: { state: { ne: "closed" } } },
      }),
    ]);

    const lateAt = came.size === 0 ? await findLateStarts(everyday) : new Map<string, string>();

    const shown = new Set(
      listShown({
        count: (rows) => rows.reduce((sum, [, { of }]) => sum + of, 0),
        idOf: ([id]) => id,
        rows: [...cameByClass],
      }).map(([id]) => id),
    );

    const place = findSchoolPlace(school);

    return {
      asOf: now.toISOString(),
      classes: classes
        // One nobody is in, or of the year after this one, has nobody to count.
        .filter(({ id }) => byClass.has(id))
        .map(({ gradeKeys, id, name }) => ({
          gradeKeys,
          here: shown.has(id) ? showCame(cameByClass.get(id)) : null,
          id,
          name,
          students: hideFew(byClass.get(id) ?? 0),
        }))
        .toSorted((a, b) => byClassName(a.name, b.name)),
      color: school.color,
      counted: came.get(insideId)?.classes ?? 0,
      crestUrl: school.crestUrl,
      grades: place.stages.flatMap(({ grades }) => grades),
      here: showCame(came.get(insideId)),
      id: insideId,
      languages: place.languages,
      lateAt: lateAt.get(insideId) ?? null,
      leaders:
        leaders?.map((person) => ({
          email: person.contacts.find(({ channel }) => channel === "email")?.address ?? null,
          id: person.id,
          isIn: person.logins.length > 0,
          name: getFullName(person),
          phone: person.contacts.find(({ channel }) => channel !== "email")?.address ?? null,
        })) ?? null,
      name: school.name,
      students: hideFew(bySchool.get(insideId) ?? 0),
    };
  },
});
