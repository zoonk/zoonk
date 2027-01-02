import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { takesAttendance } from "../attendance/takes-attendance";
import { byClassName } from "../classes/class-order";
import { getFullName } from "../day/shown-name";
import { showAddress } from "../imports/read-contacts";
import { localizedSchema } from "../places/place-schema";
import { listShown } from "../results/small-groups";
import { LEADER_ROLES } from "../roles/leaders";
import { liveRole } from "../roles/role-rules";
import { findSchoolPlace } from "../schools/school-place";
import { countHere, countStudents, findLateStarts } from "./count-schools";
import { cameSchema, hideFew, showCame, townSchoolSchema } from "./list-town-schools";

export const oneSchoolSchema = townSchoolSchema.omit({ start: true }).extend({
  asOf: z.iso.datetime(),
  classes: z.array(
    z.object({
      gradeKeys: z.array(z.string()),
      /** Null while the class didn't say, for a handful of students, and where it would give a small class away. */
      here: cameSchema.nullable(),
      id: z.string(),
      name: z.string(),
      /** Null for a handful of students, and where it would give a small class away. */
      students: z.int().nullable(),
    }),
  ),
  /** Classes that took attendance today. */
  counted: z.int(),
  grades: z.array(z.object({ key: z.string(), name: localizedSchema })),
  languages: z.array(z.string()),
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
        /** The phone as people there write it. */
        phoneShown: z.string().nullable(),
      }),
    )
    .nullable(),
});

/** The classes whose number of students gives nobody away. */
function listShownIds(students: ReadonlyMap<string, number>): Set<string> {
  const shown = listShown({
    count: (rows) => rows.reduce((sum, [, count]) => sum + count, 0),
    idOf: ([id]) => id,
    rows: [...students],
  });

  return new Set(shown.map(([id]) => id));
}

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

    // The school's own number is shown, so a second small class stays out too.
    const shown = listShownIds(byClass);
    const cameShown = listShownIds(new Map([...cameByClass].map(([id, { of }]) => [id, of])));

    const place = findSchoolPlace(school);

    return {
      asOf: now.toISOString(),
      classes: classes
        // One nobody is in, or of the year after this one, has nobody to count.
        .filter(({ id }) => byClass.has(id))
        .map(({ gradeKeys, id, name }) => ({
          gradeKeys,
          here: shown.has(id) && cameShown.has(id) ? showCame(cameByClass.get(id)) : null,
          id,
          name,
          students: shown.has(id) ? (byClass.get(id) ?? null) : null,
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
        leaders?.map((person) => {
          const phone = person.contacts.find(({ channel }) => channel !== "email")?.address ?? null;

          return {
            email: person.contacts.find(({ channel }) => channel === "email")?.address ?? null,
            id: person.id,
            isIn: person.logins.length > 0,
            name: getFullName(person),
            phone,
            phoneShown: phone && showAddress({ address: phone, place: school.place }),
          };
        }) ?? null,
      name: school.name,
      students: hideFew(bySchool.get(insideId) ?? 0),
    };
  },
});
