import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { NAME_PARTS, getFullName } from "../day/shown-name";
import { isSealed } from "../history/shown-changes";
import { RECORD_TABLES, type RecordFile, type RecordTable, SKILLS_FILE } from "./record-tables";
import { type RecordRow, TABLE_READERS } from "./table-readers";
import { SKILL_COLUMNS, nameTakenSkills } from "./taken-skills";

const PAGE = 1000;

/** The school's id is the same in every row, and a digest finds a number again without saying it. */
export const LEFT_OUT = new Set(["officialNumberDigest", "schoolId"]);

/** Each gets the name beside it, so a row reads by itself. */
const NAMED = new Set([
  "aboutId",
  "adultId",
  "assignmentId",
  "childId",
  "classId",
  "classSubjectId",
  "columnId",
  "enrollmentId",
  "personId",
  "senderId",
  "studentId",
  "teacherId",
]);

export type TablePage = { header: string[]; name: RecordFile; rows: string[][] };

/** By the id of a person, of an enrollment, of a class, or of what was given and marked there. */
async function readNames(db: SchoolsDb, schoolId: string): Promise<Map<string, string>> {
  const people = await db.query.schoolPeople.findMany({
    columns: { ...NAME_PARTS.columns, id: true },
    where: { schoolId },
  });

  const classes = await db.query.schoolClasses.findMany({
    columns: { id: true, name: true },
    with: { year: { columns: { name: true } } },
  });

  const subjects = await db.query.classSubjects.findMany({
    columns: { id: true, subjectKey: true },
  });

  // A test can hold every question it asks, and only its name is needed.
  const given = await db.query.assignments.findMany({ columns: { id: true, title: true } });
  const columns = await db.query.markColumns.findMany({ columns: { id: true, title: true } });

  const enrollments = await db.query.enrollments.findMany({
    columns: { id: true, personId: true },
  });

  const byId = new Map(people.map((person) => [person.id, getFullName(person)]));

  return new Map([
    ...byId,
    ...enrollments.map(({ id, personId }) => [id, byId.get(personId) ?? ""] as const),
    ...subjects.map(({ id, subjectKey }) => [id, subjectKey] as const),
    ...[...given, ...columns].map(({ id, title }) => [id, title ?? ""] as const),
    ...classes.map(({ id, name, year }) => [id, `${name} (${year.name})`] as const),
  ]);
}

function openSealed(value: unknown): unknown {
  return typeof value === "string" && isSealed(value) ? unseal(value) : value;
}

const isOfSkills = (key: string) => /skillIds?$/iu.test(key);

/** The ids in what a column or a part of one is called by, so the file that names them has each. */
function keepSkills({
  key,
  skillIds,
  value,
}: {
  key: string;
  skillIds: Set<string>;
  value: unknown;
}) {
  for (const id of isOfSkills(key) ? [value].flat() : []) {
    if (isUuid(id)) {
      skillIds.add(id);
    }
  }
}

/** A date as a date, words as they were written, and anything with parts as JSON. */
function toText(value: unknown, skillIds: Set<string>): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (value instanceof Date) {
    return value.toISOString().replace("T00:00:00.000Z", "");
  }

  const opened = openSealed(value);

  return typeof opened === "string"
    ? opened
    : JSON.stringify(opened, (key, part: unknown) => {
        keepSkills({ key, skillIds, value: part });
        return openSealed(part);
      });
}

function toCells({
  columns,
  names,
  row,
  skillIds,
}: {
  columns: readonly string[];
  names: ReadonlyMap<string, string>;
  row: RecordRow;
  skillIds: Set<string>;
}): string[] {
  return columns.flatMap((column) => {
    keepSkills({ key: column, skillIds, value: row[column] });
    const text = toText(row[column], skillIds);
    return NAMED.has(column) ? [text, names.get(text) ?? ""] : [text];
  });
}

export function toHeader(columns: readonly string[]): string[] {
  return columns.flatMap((column) =>
    NAMED.has(column) ? [column, `${column.slice(0, -"Id".length)}Name`] : [column],
  );
}

function readPage({
  after,
  name,
  schoolId,
}: {
  after: string | null;
  name: RecordTable;
  schoolId: string;
}): Promise<RecordRow[] | null> {
  return workInSchool(schoolId, ({ db }) =>
    TABLE_READERS[name](db, {
      limit: PAGE,
      orderBy: { id: "asc" },
      where: { schoolId, ...(after && { id: { gt: after } }) },
    }),
  );
}

async function* readTable({
  name,
  names,
  schoolId,
  skillIds,
}: {
  name: RecordTable;
  names: ReadonlyMap<string, string>;
  schoolId: string;
  /** Filled with every skill the rows say. */
  skillIds: Set<string>;
}): AsyncGenerator<TablePage> {
  let after: string | null = null;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts where the one before ended.
    const rows: RecordRow[] = (await readPage({ after, name, schoolId })) ?? [];
    const [first] = rows;

    if (!first) {
      return;
    }

    const columns = Object.keys(first).filter((column) => !LEFT_OUT.has(column));

    yield {
      header: toHeader(columns),
      name,
      rows: rows.map((row) => toCells({ columns, names, row, skillIds })),
    };

    after = rows.length === PAGE ? (rows.at(-1)?.id ?? null) : null;
  } while (after);
}

/**
 * Every table, a page at a time, so a large school never has to fit in memory. Empty ones are left out. Last comes
 * what each skill in them is called, since an id says nothing to whoever opens them.
 */
export async function* readTables(schoolId: string): AsyncGenerator<TablePage> {
  const names = await workInSchool(schoolId, ({ db }) => readNames(db, schoolId));
  const skillIds = new Set<string>();

  for (const name of names ? RECORD_TABLES : []) {
    yield* readTable({ name, names: names ?? new Map(), schoolId, skillIds });
  }

  const skills = await nameTakenSkills({ schoolId, skillIds: [...skillIds] });

  if (skills.length > 0) {
    yield { header: SKILL_COLUMNS, name: SKILLS_FILE, rows: skills };
  }
}
