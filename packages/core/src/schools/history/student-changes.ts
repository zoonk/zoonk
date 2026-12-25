import "server-only";
import { type Filter, type SchoolHistory, sql } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { NAME_PARTS, toFullName } from "../keys/key-students";
import { type Localized } from "../places/place-schema";
import { readName } from "../places/read-name";
import { type YearRules, yearRulesSchema } from "../places/year-schema";

const gradeSchema = z.object({
  columnId: z.string(),
  enrollmentId: z.string(),
  mark: z.union([z.number(), z.string()]),
  title: z.string(),
});

/** What a change of a class says about its students: a list of grades, or an attendance's codes by student. */
const writtenSchema = z.object({
  day: z.iso.date().optional(),
  enrollmentId: z.string().optional(),
  marks: z.union([z.array(gradeSchema), z.record(z.string(), z.string())]).optional(),
});

type Written = z.output<typeof writtenSchema>;
type Row = Pick<SchoolHistory, "after" | "before" | "classId">;
type Said = Localized | number | string;

type Fact = {
  enrollmentId: string;
  /** An attendance's own key, which only its class's rules name. */
  isCode: boolean;
  title: string | null;
  value: number | string;
};

export type StudentChange = {
  after: Said;
  before: Said;
  enrollmentId: string;
  /** Tells two grades of one student apart. */
  id: string;
  /** Null when it's nobody's to read here. */
  name: string | null;
  /** The test or the work the grade is of. */
  title: string | null;
};

const read = (fields: unknown): Written | null => writtenSchema.safeParse(fields).data ?? null;

function listFacts({ marks = [] }: Written): [string, Fact][] {
  return Array.isArray(marks)
    ? marks.map(({ columnId, enrollmentId, mark, title }) => [
        `${enrollmentId} ${columnId}`,
        { enrollmentId, isCode: false, title, value: mark },
      ])
    : Object.entries(marks).map(([enrollmentId, value]) => [
        enrollmentId,
        { enrollmentId, isCode: true, title: null, value },
      ]);
}

type Codes = YearRules["attendance"]["codes"];

/** Whoever isn't in an attendance was in the room. Before the first one, nobody had said anything. */
function sayFact({
  codes,
  fact,
  isCode,
  isTaken,
}: {
  codes: Codes;
  fact: Fact | undefined;
  isCode: boolean;
  isTaken: boolean;
}): Said {
  if (!isCode) {
    return fact?.value ?? "";
  }

  const code = codes.find(({ key, meaning }) =>
    fact ? key === fact.value : meaning === "present",
  );

  // One the school took out since is said as it was kept.
  return isTaken && code ? code.label : (fact?.value ?? "");
}

function listChanges(row: Row, codes: Codes): Omit<StudentChange, "name">[] {
  const [before, after] = [read(row.before), read(row.after)];
  const old = new Map(before ? listFacts(before) : []);
  const next = new Map(after ? listFacts(after) : []);

  return [...new Set([...old.keys(), ...next.keys()])].flatMap((key) => {
    const [was, is] = [old.get(key), next.get(key)];
    const fact = is ?? was;

    return fact && was?.value !== is?.value
      ? [
          {
            after: sayFact({ codes, fact: is, isCode: fact.isCode, isTaken: true }),
            before: sayFact({ codes, fact: was, isCode: fact.isCode, isTaken: before !== null }),
            enrollmentId: fact.enrollmentId,
            id: key,
            title: fact.title,
          },
        ]
      : [];
  });
}

/** What each class calls being away, late or here, by its own year. */
async function readCodes(db: SchoolsDb, rows: readonly Row[]): Promise<Map<string, Codes>> {
  const classIds = rows.flatMap(({ after, classId }) => {
    const marks = read(after)?.marks;
    return classId && marks && !Array.isArray(marks) ? [classId] : [];
  });

  const classes = await db.query.schoolClasses.findMany({
    columns: { id: true, yearId: true },
    where: { id: { in: [...new Set(classIds)] } },
  });

  const years = await db.query.schoolYears.findMany({
    columns: { id: true, rules: true },
    where: { id: { in: [...new Set(classes.map(({ yearId }) => yearId))] } },
  });

  const codesOf = new Map(
    years.map(({ id, rules }) => [id, yearRulesSchema.parse(rules).attendance.codes]),
  );

  return new Map(classes.map(({ id, yearId }) => [id, codesOf.get(yearId) ?? []]));
}

export type RowStudents = {
  changes: StudentChange[];
  /** The day an attendance is of. */
  day: string | null;
  /** Whom the whole change is about, when its class is what it was made in. */
  name: string | null;
};

/**
 * Whose grade or attendance each change was, with what it was and what it is. The history keeps only their place in
 * the class, so a name is read now, and only for whoever may open a student.
 */
export async function readStudentChanges<One extends Row>({
  db,
  mayName,
  rows,
}: {
  db: SchoolsDb;
  mayName: boolean;
  rows: readonly One[];
}): Promise<(row: One) => RowStudents> {
  const codes = await readCodes(db, rows);

  const found = new Map(
    rows.map((row) => {
      const written = read(row.after) ?? read(row.before);

      return [
        row,
        {
          about: written?.enrollmentId ?? null,
          changes: listChanges(row, codes.get(row.classId ?? "") ?? []),
          day: written?.day ?? null,
        },
      ];
    }),
  );

  const ids = [...found.values()].flatMap(({ about, changes }) => [
    ...(about ? [about] : []),
    ...changes.map(({ enrollmentId }) => enrollmentId),
  ]);

  const places = mayName
    ? await db.query.enrollments.findMany({
        columns: { id: true },
        where: { id: { in: [...new Set(ids)] } },
        with: { person: NAME_PARTS },
      })
    : [];

  const nameOf = new Map(places.map(({ id, person }) => [id, toFullName(person)]));

  return (row) => {
    const { about = null, changes = [], day = null } = found.get(row) ?? {};

    return {
      changes: changes.map((one) => ({ ...one, name: nameOf.get(one.enrollmentId) ?? null })),
      day,
      name: nameOf.get(about ?? "") ?? null,
    };
  };
}

/** Each student of a change with what it said of them, in the place's own words, for a file. */
export function sayStudents({
  changes,
  languages,
  side,
}: {
  changes: readonly StudentChange[];
  languages: string[];
  side: "after" | "before";
}): Record<string, string>[] | null {
  const [language = ""] = languages;

  const say = (said: Said) =>
    typeof said === "object" ? readName({ language, languages, name: said }) : String(said);

  return changes.length === 0
    ? null
    : changes.map(({ enrollmentId, name, title, ...said }) => ({
        student: name ?? enrollmentId,
        ...(title && { of: title }),
        is: say(said[side]),
      }));
}

/** The changes made in a class that say something new of one of these places in it. */
export function changesOne(enrollmentIds: readonly string[]) {
  const ids = sql.param([...enrollmentIds]);

  return {
    RAW: ({ after, before }) => sql`(
      ${after}->>'enrollmentId' = ANY(${ids}::text[])
      OR jsonb_path_query_array(${after}, '$.marks[*].enrollmentId') ?| ${ids}::text[]
      OR jsonb_path_query_array(${before}, '$.marks[*].enrollmentId') ?| ${ids}::text[]
      OR EXISTS (
        SELECT 1 FROM unnest(${ids}::text[]) AS one(id)
        WHERE (${before}->'marks'->one.id) IS DISTINCT FROM (${after}->'marks'->one.id)
      ))`,
  } satisfies Filter<"schoolHistories">;
}
