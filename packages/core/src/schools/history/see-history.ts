import { type Filter, asc, desc, sql } from "@zoonk/db";
import { addIsoDays, getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { AREA_NAMES, type SchoolArea, asksSecondStep, isPrivateArea } from "../access/areas";
import { defineSchoolChange, defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { NAME_PARTS, toFullName } from "../keys/key-students";
import { toSchoolSearch } from "../official-schools/official-school";
import { type May } from "../roles/role-rules";
import { isSealed, toShownChanges } from "./shown-changes";

const PAGE = 50;
const MAX_NAME = 80;
const MOST_ROWS_A_DAY = 50_000;
/** The kinds the page sorts it by. A kind this reader may see none of isn't offered. */
export const HISTORY_KINDS = {
  access: ["exports", "keys", "roles", "settings"],
  health: ["care", "health"],
  marks: ["marks", "results"],
  people: ["contacts", "custody", "people"],
} as const satisfies Record<string, readonly SchoolArea[]>;

export type HistoryKind = keyof typeof HISTORY_KINDS;
const KINDS = Object.keys(HISTORY_KINDS).filter(
  (kind): kind is HistoryKind => kind in HISTORY_KINDS,
);

/** That it was opened or changed is for this page. What it says is for whoever opens it there. */
function hidesChanges(area: string): boolean {
  const known = AREA_NAMES.find((key) => key === area);
  return !known || isPrivateArea(known) || asksSecondStep({ action: "see", area: known });
}

/** What someone may not read isn't in their history either. */
function listAreas(may: May, among: readonly SchoolArea[] = AREA_NAMES): SchoolArea[] {
  return among.filter((area) => may("see", area));
}

async function readNames({
  db,
  rows,
}: {
  db: SchoolsDb;
  rows: readonly { classId: string | null; personId: string | null }[];
}) {
  const personIds = [...new Set(rows.flatMap(({ personId }) => personId ?? []))];
  const classIds = [...new Set(rows.flatMap(({ classId }) => classId ?? []))];

  const [people, classes] = [
    await db.query.schoolPeople.findMany({
      columns: { ...NAME_PARTS.columns, id: true },
      where: { id: { in: personIds } },
    }),
    await db.query.schoolClasses.findMany({
      columns: { id: true, name: true },
      where: { id: { in: classIds } },
    }),
  ];

  return {
    classes: new Map(classes.map(({ id, name }) => [id, name])),
    people: new Map(people.map((person) => [person.id, toFullName(person)])),
  };
}

/** Whoever did it or whom it's about, by any part of their name. */
async function matchName({ db, name }: { db: SchoolsDb; name: string }) {
  const people = await db.query.schoolPeople.findMany({
    columns: { id: true },
    limit: 200,
    orderBy: { id: "asc" },
    where: { searchName: { like: `%${toSchoolSearch(name)}%` } },
  });

  const ids = people.map(({ id }) => id);
  return { OR: [{ personId: { in: ids } }, { actorId: { in: ids } }] };
}

const changeSchema = z.object({
  after: z.union([z.number(), z.string()]),
  before: z.union([z.number(), z.string()]),
  isRole: z.boolean(),
});

const rowSchema = z.object({
  action: z.enum(["change", "see"]),
  actorName: z.string(),
  area: z.string(),
  at: z.iso.datetime(),
  /** Which change or read it was, for the page to name. */
  capability: z.string(),
  changes: z.array(changeSchema),
  className: z.string().nullable(),
  id: z.string(),
  personName: z.string().nullable(),
});

/** What's older than a row, as the page before ended with it. Nothing is when the row isn't there. */
function olderThan(id: string) {
  return {
    RAW: (row) => sql`(${row.createdAt}, ${row.id}) < (
      SELECT last.created_at, last.id FROM school_history AS last WHERE last.id = ${id}::uuid)`,
  } satisfies Filter<"schoolHistories">;
}

/** Who saw or changed what, newest first. Nobody can edit it. */
export const seeHistory = defineSchoolRead({
  area: "history",
  input: z.strictObject({
    /** The last row of the page before. */
    after: uuidSchema().nullable(),
    kind: z.enum(KINDS).nullable(),
    name: z.string().trim().max(MAX_NAME),
    schoolId: uuidSchema(),
  }),
  name: "seeHistory",
  output: z.object({
    canExport: z.boolean(),
    hasMore: z.boolean(),
    kinds: z.array(z.enum(KINDS)),
    rows: z.array(rowSchema),
    timeZone: z.string(),
    /** The last day there is to download, by the school's own clock. */
    today: z.iso.date(),
  }),
  run: async ({ db, may, now, school }, { after, kind, name }) => {
    const areas = listAreas(may, kind ? HISTORY_KINDS[kind] : AREA_NAMES);

    const found = await db.query.schoolHistories.findMany({
      limit: PAGE + 1,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        area: { in: areas },
        ...(name && (await matchName({ db, name }))),
        ...(after && olderThan(after)),
      },
    });

    const rows = found.slice(0, PAGE);
    const { classes, people } = await readNames({ db, rows });

    return {
      canExport: may("change", "exports"),
      hasMore: found.length > PAGE,
      kinds: KINDS.filter((key) => listAreas(may, HISTORY_KINDS[key]).length > 0),
      rows: rows.map((row) => ({
        action: row.action,
        actorName: row.actorName,
        area: row.area,
        at: row.createdAt.toISOString(),
        capability: row.capability,
        changes: hidesChanges(row.area) ? [] : toShownChanges(row.before, row.after),
        className: row.classId && (classes.get(row.classId) ?? null),
        id: row.id,
        personName: row.personId && (people.get(row.personId) ?? null),
      })),
      timeZone: school.timeZone,
      today: getIsoDay({ now, timeZone: school.timeZone }),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** What a sealed text says stays with whoever may open it, one at a time. */
function toFileValue(fields: unknown): string {
  return fields === null
    ? ""
    : JSON.stringify(fields, (_key, value: unknown) =>
        typeof value === "string" && isSealed(value) ? "sealed" : value,
      );
}

/** One day's history for a file, by the school's own clock. Taking it is in the history too. */
export const exportHistory = defineSchoolChange({
  area: "exports",
  input: z.strictObject({ day: z.iso.date(), schoolId: uuidSchema() }),
  name: "exportHistory",
  output: z.object({ rows: z.array(z.array(z.string())) }),
  run: async ({ db, may, school }, { day }) => {
    const { timeZone } = school;

    const startOf = (isoDay: string) =>
      getStartOfLocalDay({ localDate: parseIsoDay(isoDay), timeZone });

    const found = await db.query.schoolHistories.findMany({
      limit: MOST_ROWS_A_DAY,
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: {
        area: { in: may("see", "history") ? listAreas(may) : [] },
        createdAt: { gte: startOf(day), lt: startOf(addIsoDays({ day, days: 1 })) },
      },
    });

    const { classes, people } = await readNames({ db, rows: found });

    return {
      after: { day, rows: found.length },
      before: null,
      output: {
        rows: found.map((row) => [
          row.createdAt.toISOString(),
          row.actorName,
          row.actorRole,
          row.action,
          row.area,
          row.capability,
          (row.personId && people.get(row.personId)) ?? "",
          (row.classId && classes.get(row.classId)) ?? "",
          toFileValue(row.before),
          toFileValue(row.after),
        ]),
      },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
