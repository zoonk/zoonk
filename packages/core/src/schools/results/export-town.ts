import "server-only";
import { foundRow } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolList, refuse } from "../access/define-school-capability";
import { askSchoolNow, changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { nameCourses } from "../classes/name-courses";
import { findFollowedInPlace, followedSchema, skillCodeSchema } from "../library/skill-codes";
import { findPlace } from "../places/find-place";
import { localizedSchema } from "../places/place-schema";
import { askedTownSchema, readTown } from "./read-town";
import { type Counted, type TownSquare } from "./read-town-counts";
import { type UseRow, keepUsedMonths, toUseOfEach, useSchema } from "./read-use";
import { toCodes } from "./report-rows";
import { type UseMonthRow, toNamer, toUseRow } from "./school-rows";
import { nameSkills } from "./see-class-report";
import { readTownUse } from "./see-use";
import { nameTown, toParts } from "./town-parts";

const squareSchema = z.strictObject({ gradeKey: z.string().min(1), subjectKey: z.string().min(1) });

/** `square` is one grade in one subject. Null for every one. */
const takenSchema = askedTownSchema.extend({ square: squareSchema.nullable() });

const townRowSchema = z.object({
  change: z.int().nullable(),
  gradeKey: z.string(),
  school: z.string(),
  share: z.number().nullable(),
  students: z.int().nullable(),
  subjectKey: z.string(),
});

const useRowSchema = useSchema.extend({
  done: z.int().nullable(),
  enrolled: z.int().nullable(),
  gradeKey: z.string(),
  month: z.string(),
  school: z.string(),
  students: z.int().nullable(),
  subjectKey: z.string(),
});

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

type Inside = Awaited<ReturnType<typeof readTown>>["inside"];

/** Each school of one group of numbers, by name. A small one has its name and no number. */
function toSchoolRows(rows: readonly Counted[], inside: Inside) {
  const parts = toParts(rows);

  return inside.toSorted(byName).flatMap(({ id, name }) => {
    const part = parts.get(id);
    const own = rows.find(({ schoolId }) => schoolId === id);

    return part && own
      ? [
          {
            ...part,
            gradeKey: own.gradeKey,
            school: name,
            students: part.share === null ? null : own.now.students,
            subjectKey: own.subjectKey,
          },
        ]
      : [];
  });
}

/** The same for how much they did, a month at a time. */
function toUseRows(rows: readonly UseRow[], inside: Inside) {
  const names = new Map(inside.map(({ id, name }) => [id, name]));

  const squares = Map.groupBy(rows, ({ gradeKey, month, subjectKey }) =>
    [month?.toISOString(), gradeKey, subjectKey].join(" "),
  );

  return [...squares.values()].flatMap((own) => {
    const each = toUseOfEach(own, ({ schoolId }) => schoolId);

    return own
      .map((row) => ({
        ...toUseRow(row, each.get(row.schoolId)),
        gradeKey: row.gradeKey,
        name: names.get(row.schoolId) ?? "",
        subjectKey: row.subjectKey,
      }))
      .toSorted(byName)
      .map(({ name, ...row }) => ({ ...row, school: name }));
  });
}

/** Every school in every square, by name, what each knows of every skill there, and how much each did. */
export const listTownRows = defineSchoolList({
  area: "results",
  complete: async ({ skills, subjects, ...taken }) => ({
    ...taken,
    skills: await nameSkills(skills),
    subjects: await nameCourses(subjects),
  }),
  from: ({ schoolId }) => ({ town: schoolId }),
  input: takenSchema,
  name: "listTownRows",
  output: z.object({
    grades: z.array(z.object({ key: z.string(), name: localizedSchema })),
    languages: z.array(z.string()),
    rows: z.array(townRowSchema),
    skills: z.array(
      townRowSchema.extend({
        codes: z.array(skillCodeSchema),
        followed: followedSchema,
        name: z.string(),
        skillId: z.string(),
      }),
    ),
    subjects: z.array(z.object({ key: z.string(), name: localizedSchema })),
    use: z.array(useRowSchema),
  }),
  run: async (reading, asked) => {
    const read = await readTown(reading, { ...asked, isClose: true });
    const { inside, town } = read;
    const { square } = asked;

    const isAsked = ({ gradeKey, subjectKey }: TownSquare) =>
      !square || (square.gradeKey === gradeKey && square.subjectKey === subjectKey);

    const used = await readTownUse(reading, asked.schoolId);
    const use = keepUsedMonths(used.rows.filter((row) => isAsked(row)));
    const names = nameTown({ inside, squares: [...read.counted, ...use], town });

    const squares = names.grades.flatMap(({ key: gradeKey }) =>
      names.subjects.map(({ key: subjectKey }) => ({ gradeKey, subjectKey })),
    );

    const placeOf = (row: TownSquare) =>
      squares.findIndex(
        ({ gradeKey, subjectKey }) => gradeKey === row.gradeKey && subjectKey === row.subjectKey,
      );

    const groups = Map.groupBy(read.counted, ({ gradeKey, skillId, subjectKey }) =>
      [gradeKey, subjectKey, skillId].join(":"),
    );

    const rules = findPlace({ changes: town.settings.place, code: town.place });
    const day = getIsoDay({ now: reading.now, timeZone: town.timeZone });

    const rows = [...groups.values()]
      .flatMap((own) =>
        own
          .slice(0, 1)
          .flatMap(({ skillId }) => toSchoolRows(own, inside).map((row) => ({ ...row, skillId }))),
      )
      .toSorted((a, b) => placeOf(a) - placeOf(b));

    return {
      grades: names.grades,
      languages: names.languages,
      rows: rows.filter(({ skillId }) => skillId === null),
      skills: rows.flatMap(({ skillId, ...row }) =>
        skillId
          ? [
              {
                ...row,
                codes: [],
                followed: findFollowedInPlace({ ...row, day, rules }),
                name: "",
                skillId,
              },
            ]
          : [],
      ),
      subjects: names.subjects,
      use: toUseRows(use, inside).toSorted(
        (a, b) => a.month.localeCompare(b.month) || placeOf(a) - placeOf(b),
      ),
    };
  },
});

/** That somebody took a town's results out. The numbers are read as that same person, by `listTownRows`. */
export const exportTownResults = defineSchoolChange({
  area: "results",
  input: takenSchema,
  name: "exportTownResults",
  output: z.object({ name: z.string(), takenOn: z.string(), test: z.string().nullable() }),
  run: async ({ db, now, school }, { source, square }) => {
    if (school.kind !== "network") {
      return refuse("nothing");
    }

    const round =
      source && uuidSchema().safeParse(source).success
        ? foundRow(await db.query.testRounds.findFirst({ where: { id: source } }))
        : null;

    const test = round?.title ?? null;

    return {
      after: { ...square, title: test },
      before: null,
      output: { name: school.name, takenOn: getIsoDay({ now, timeZone: school.timeZone }), test },
    };
  },
  target: ({ schoolId }) => ({ ownAt: schoolId }),
});

export const askedTownReportSchema = takenSchema;
type Asked = z.output<typeof takenSchema>;

type TownRow = {
  change: number | null;
  grade: string;
  right: number | null;
  school: string;
  students: number | null;
  subject: string;
};

export type TownFile = {
  name: string;
  results: TownRow[];
  skills: (TownRow & { codes: string; skill: string })[];
  takenOn: string;
  /** The test it's from. Null for what students were asked in the last three months. */
  test: string | null;
  use: UseMonthRow[];
};

/** Asked before the download starts, which can't stop to ask who they are. */
export function mayTakeTownResults(asked: Asked): Promise<SchoolAnswer<unknown>> {
  return mayChangeSchool(exportTownResults, asked);
}

/** A town's results as tables, once it's written down that this person took them. */
export async function takeTownResults({
  language,
  ...asked
}: Asked & { language: string }): Promise<SchoolAnswer<TownFile>> {
  const written = await changeSchool(exportTownResults, asked);

  if (written.status !== "ready") {
    return written;
  }

  const answer = await askSchoolNow(listTownRows, asked);

  if (answer.status !== "ready") {
    return answer;
  }

  const { grades, languages, rows, skills, subjects, use } = answer.data;
  const nameOf = toNamer({ language, languages });

  const toRow = ({
    change,
    gradeKey,
    school,
    share,
    students,
    subjectKey,
  }: (typeof rows)[number]): TownRow => ({
    change,
    grade: nameOf(grades, gradeKey),
    right: share,
    school,
    students,
    subject: nameOf(subjects, subjectKey),
  });

  return {
    data: {
      ...written.data,
      results: rows.map((row) => toRow(row)),
      skills: skills.map(({ codes, name, ...row }) => ({
        ...toRow(row),
        codes: toCodes(codes),
        skill: name,
      })),
      use: use.map(({ gradeKey, subjectKey, ...row }) => ({
        ...row,
        grade: nameOf(grades, gradeKey),
        subject: nameOf(subjects, subjectKey),
      })),
    },
    status: "ready",
  };
}
