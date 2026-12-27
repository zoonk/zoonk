import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolList, refuse } from "../access/define-school-capability";
import { askSchoolNow, changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema } from "../places/place-schema";
import { readName } from "../places/read-name";
import { toPercentText } from "./percent-text";
import { askedTownSchema, readTown } from "./read-town";
import { isWhole, nameTown, toParts } from "./town-parts";

const squareSchema = z.strictObject({ gradeKey: z.string().min(1), subjectKey: z.string().min(1) });

/** `square` is one grade in one subject. Null for every one. */
const takenSchema = askedTownSchema.extend({ square: squareSchema.nullable() });

/** Every school in every square, by name. A small one has its name and no number. */
export const listTownRows = defineSchoolList({
  area: "results",
  complete: async ({ subjects, ...taken }) => ({ ...taken, subjects: await nameCourses(subjects) }),
  from: ({ schoolId }) => ({ town: schoolId }),
  input: takenSchema,
  name: "listTownRows",
  output: z.object({
    grades: z.array(z.object({ key: z.string(), name: localizedSchema })),
    languages: z.array(z.string()),
    rows: z.array(
      z.object({
        change: z.int().nullable(),
        gradeKey: z.string(),
        school: z.string(),
        share: z.number().nullable(),
        students: z.int().nullable(),
        subjectKey: z.string(),
      }),
    ),
    subjects: z.array(z.object({ key: z.string(), name: localizedSchema })),
  }),
  run: async (reading, asked) => {
    const read = await readTown(reading, { ...asked, isClose: true });

    const whole = read.counted.filter((row) => isWhole(row));
    const names = nameTown(read);

    const rows = names.grades.flatMap(({ key: gradeKey }) =>
      names.subjects.flatMap(({ key: subjectKey }) => {
        const own = whole.filter(
          (row) => row.gradeKey === gradeKey && row.subjectKey === subjectKey,
        );

        const parts = toParts(own);

        return read.inside
          .toSorted((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
          .flatMap(({ id, name }) => {
            const part = parts.get(id);
            const students = own.find(({ schoolId }) => schoolId === id)?.now.students ?? null;

            return part
              ? [
                  {
                    ...part,
                    gradeKey,
                    school: name,
                    students: part.share === null ? null : students,
                    subjectKey,
                  },
                ]
              : [];
          });
      }),
    );

    return { ...names, rows };
  },
});

/** That somebody took a town's results out. The numbers are read as that same person, by `listTownRows`. */
export const exportTownResults = defineSchoolChange({
  area: "results",
  input: takenSchema,
  name: "exportTownResults",
  output: z.object({}),
  run: async ({ db, school }, { source, square }) => {
    if (school.kind !== "network") {
      return refuse("nothing");
    }

    const round =
      source && uuidSchema().safeParse(source).success
        ? foundRow(await db.query.testRounds.findFirst({ where: { id: source } }))
        : null;

    return { after: { ...square, title: round?.title ?? null }, before: null, output: {} };
  },
  target: ({ schoolId }) => ({ ownAt: schoolId }),
});

export const takenTownSchema = takenSchema.extend({ language: z.string().min(2) });

/** A town's results as a table, once it's written down that this person took them. */
export async function takeTownResults({
  language,
  ...asked
}: z.output<typeof takenTownSchema>): Promise<SchoolAnswer<{ rows: string[][] }>> {
  const written = await changeSchool(exportTownResults, asked);

  if (written.status !== "ready") {
    return written;
  }

  const answer = await askSchoolNow(listTownRows, asked);

  if (answer.status !== "ready") {
    return answer;
  }

  const { grades, languages, rows, subjects } = answer.data;

  const nameOf = (list: typeof subjects, key: string) =>
    readName({
      language,
      languages,
      name: list.find((one) => one.key === key)?.name ?? { en: key },
    });

  return {
    data: {
      rows: rows.map(({ change, gradeKey, school, share, students, subjectKey }) => [
        nameOf(grades, gradeKey),
        school,
        nameOf(subjects, subjectKey),
        toPercentText(share),
        change === null ? "" : String(change),
        students === null ? "" : String(students),
      ]),
    },
    status: "ready",
  };
}
