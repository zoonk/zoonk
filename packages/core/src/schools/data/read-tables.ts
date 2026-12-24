import "server-only";
import { Prisma } from "@zoonk/db";
import { type SchoolArea } from "../access/areas";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { isSealed } from "../history/shown-changes";
import { toFullName } from "../keys/key-students";
import { listPersonIds } from "../people/person-ids";
import { ASKED } from "../safety/ask-reasons";
import { RECORD_TABLE_NAMES, type RecordTableName, getRecordTable } from "./record-tables";

const PAGE = 1000;

/** The school's id is the same in every row, and a digest finds a number again without saying it. */
const LEFT_OUT = new Set(["official_number_digest", "school_id"]);
/** What a teacher hasn't said yet, or a model said first, isn't a child's record. */
const DRAFTS = new Set(["comment_draft", "first_read"]);

type Row = Record<string, unknown> & { id: string };
type Rows = { header: string[]; name: RecordTableName; rows: string[][] };

export type RecordsAsked = {
  /** Every area this person may see. */
  areas: readonly SchoolArea[];
  /** One child's, for a family that asked. Null for the whole school. */
  personId: string | null;
  schoolId: string;
};

type Names = { classes: Map<string, string>; people: Map<string, string> };

/** The names beside each id, so a row reads by itself. */
async function readNames(db: SchoolsDb, schoolId: string): Promise<Names> {
  const people = await db.schoolPerson.findMany({
    select: { calledName: true, familyName: true, givenName: true, id: true },
    where: { schoolId },
  });

  const classes = await db.schoolClass.findMany({
    select: { id: true, name: true, year: { select: { name: true } } },
  });

  const enrollments = await db.enrollment.findMany({ select: { id: true, personId: true } });
  const byId = new Map(people.map((person) => [person.id, toFullName(person)]));

  return {
    classes: new Map(classes.map(({ id, name, year }) => [id, `${name} (${year.name})`])),
    people: new Map([
      ...byId,
      ...enrollments.map(({ id, personId }) => [id, byId.get(personId) ?? ""] as const),
    ]),
  };
}

function openSealed(value: unknown): unknown {
  return typeof value === "string" && isSealed(value) ? unseal(value) : value;
}

/** A date as a date, words as they were written, and anything with parts as JSON. */
function toText(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (value instanceof Date) {
    return value.toISOString().replace("T00:00:00.000Z", "");
  }

  const opened = openSealed(value);
  return typeof opened === "string" ? opened : JSON.stringify(opened);
}

/** What the history says of a private record stays closed there, as on its page. */
function toHistoryText(value: unknown): string {
  return toText(
    typeof value === "object" && value !== null && !(value instanceof Date)
      ? JSON.stringify(value, (_key, part: unknown) =>
          typeof part === "string" && isSealed(part) ? "sealed" : part,
        )
      : value,
  );
}

function getNameOf({ column, names, value }: { column: string; names: Names; value: unknown }) {
  const id = String(value);
  return column === "class_id" ? names.classes.get(id) : names.people.get(id);
}

const NAMED = new Set([
  "about_id",
  "adult_id",
  "child_id",
  "class_id",
  "enrollment_id",
  "person_id",
  "sender_id",
  "student_id",
  "teacher_id",
]);

function toCells({
  columns,
  name,
  names,
  row,
}: {
  columns: readonly string[];
  name: RecordTableName;
  names: Names;
  row: Row;
}): string[] {
  const write = name === "school_history" ? toHistoryText : toText;

  return columns.flatMap((column) => {
    const value = row[column];
    return NAMED.has(column)
      ? [write(value), value ? (getNameOf({ column, names, value }) ?? "") : ""]
      : [write(value)];
  });
}

/** Rows of areas this person can't open aren't taken, and a family gets only what they may read here. */
function getRowFilter(name: RecordTableName, { areas, personId }: RecordsAsked): Prisma.Sql {
  const isTheirs = Prisma.sql`area = ANY(${[...areas]}::text[])`;

  if (name === "school_history") {
    return isTheirs;
  }

  if (name === "person_notes") {
    return personId ? Prisma.sql`family_sees` : Prisma.sql`area::text = ANY(${[...areas]}::text[])`;
  }

  if (name === "concerns") {
    return areas.includes("asks") ? Prisma.sql`true` : Prisma.sql`why <> ${ASKED}`;
  }

  return name === "term_results" && personId
    ? Prisma.sql`family_sees_at IS NOT NULL`
    : Prisma.sql`true`;
}

async function getChildFilter({
  db,
  name,
  personId,
}: {
  db: SchoolsDb;
  name: RecordTableName;
  personId: string | null;
}): Promise<Prisma.Sql> {
  if (!personId) {
    return Prisma.sql`true`;
  }

  const ids = await listPersonIds(db, personId);

  if (name === "school_people") {
    return Prisma.sql`id = ANY(${ids}::uuid[])`;
  }

  const { child } = getRecordTable(name);

  return child === "enrollment_id"
    ? Prisma.sql`enrollment_id IN (SELECT id FROM enrollments WHERE person_id = ANY(${ids}::uuid[]))`
    : Prisma.sql`${Prisma.raw(child ?? "id")} = ANY(${ids}::uuid[])`;
}

async function readPage({
  after,
  asked,
  db,
  name,
}: {
  after: string | null;
  asked: RecordsAsked;
  db: SchoolsDb;
  name: RecordTableName;
}): Promise<Row[]> {
  const ofChild = await getChildFilter({ db, name, personId: asked.personId });

  return db.$queryRaw<Row[]>`
    SELECT * FROM ${Prisma.raw(name)}
    WHERE school_id = ${asked.schoolId}::uuid
      AND id > ${after ?? "00000000-0000-0000-0000-000000000000"}::uuid
      AND ${getRowFilter(name, asked)} AND ${ofChild}
    ORDER BY id LIMIT ${PAGE}`;
}

function listTables({ areas, personId }: RecordsAsked): RecordTableName[] {
  return RECORD_TABLE_NAMES.filter((name) => {
    const { area, child } = getRecordTable(name);
    const isAsked = personId === null || name === "school_people" || child !== undefined;
    return isAsked && (area === null || areas.includes(area));
  });
}

/** The tables of areas this person can't open, for the guide to say who else can take them. */
export function listTablesLeftOut(asked: RecordsAsked): RecordTableName[] {
  const taken = new Set(listTables(asked));
  return RECORD_TABLE_NAMES.filter((name) => !taken.has(name));
}

/** Every table, a page at a time, so a large school never has to fit in memory. Empty ones are left out. */
export async function* readTables(asked: RecordsAsked): AsyncGenerator<Rows> {
  const { personId, schoolId } = asked;
  const names = await workInSchool(schoolId, ({ db }) => readNames(db, schoolId));

  if (!names) {
    return;
  }

  for (const name of listTables(asked)) {
    let after: string | null = null;
    let columns: string[] = [];

    do {
      const last: string | null = after;

      // oxlint-disable-next-line no-await-in-loop -- Each page starts where the one before ended.
      const page: Row[] | null = await workInSchool(schoolId, ({ db }) =>
        readPage({ after: last, asked, db, name }),
      );

      const rows = page ?? [];
      const [first] = rows;

      if (first && !after) {
        columns = Object.keys(first).filter(
          (column) => !LEFT_OUT.has(column) && !(personId && DRAFTS.has(column)),
        );
      }

      if (rows.length > 0) {
        yield {
          header: columns.flatMap((column) =>
            NAMED.has(column) ? [column, `${column.slice(0, -"_id".length)}_name`] : [column],
          ),
          name,
          rows: rows.map((row) => toCells({ columns, name, names, row })),
        };
      }

      after = rows.length === PAGE ? (rows.at(-1)?.id ?? null) : null;
    } while (after);
  }
}
