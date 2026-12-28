import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { NAME_PARTS, getFirstName } from "../day/shown-name";
import { localizedSchema } from "../places/place-schema";
import { liveRole } from "../roles/role-rules";
import { readYear } from "../years/saved-year";
import { byClassName } from "./class-order";
import { orderTeachers } from "./teachers";

const choiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  subjects: z.array(
    z.object({
      id: z.string(),
      key: z.string(),
      name: localizedSchema,
      /** Who is named for it now. */
      teacher: z.string().nullable(),
    }),
  ),
  /** Who has the whole class: every subject that names nobody. */
  teacher: z.string().nullable(),
});
export type TeachingChoice = z.output<typeof choiceSchema>;

/** Every class of the open year with its subjects and who has each, to say what somebody teaches. */
export const seeTeachingChoices = defineSchoolRead({
  area: "classes",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeTeachingChoices",
  output: z.object({ classes: z.array(choiceSchema) }),
  run: async ({ db, now }) => {
    const teacher = {
      columns: {},
      limit: 1,
      orderBy: orderTeachers,
      where: { ...liveRole(now), role: "teacher" },
      with: { person: NAME_PARTS },
    } as const;

    const years = await db.query.schoolYears.findMany({
      columns: { id: true },
      where: { state: "open" },
      with: {
        classes: {
          columns: { id: true, name: true },
          with: {
            roles: teacher,
            subjects: { columns: { id: true, subjectKey: true }, with: { roles: teacher } },
          },
        },
      },
    });

    const choices: TeachingChoice[] = [];

    for (const { classes, id: yearId } of years) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { rules } = await readYear(db, yearId);
      const order = rules.subjects.map(({ key }) => key);

      choices.push(
        ...classes.map(({ id, name, roles, subjects }) => ({
          id,
          name,
          subjects: subjects
            .toSorted((a, b) => order.indexOf(a.subjectKey) - order.indexOf(b.subjectKey))
            .map((subject) => ({
              id: subject.id,
              key: subject.subjectKey,
              name: rules.subjects.find(({ key }) => key === subject.subjectKey)?.name ?? {
                en: subject.subjectKey,
              },
              teacher: subject.roles[0] ? getFirstName(subject.roles[0].person) : null,
            })),
          teacher: roles[0] ? getFirstName(roles[0].person) : null,
        })),
      );
    }

    return { classes: choices.toSorted((a, b) => byClassName(a.name, b.name)) };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
