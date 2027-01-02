import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { chunk } from "@zoonk/utils/chunk";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { curriculumCountSchema } from "../curricula/curriculum-count";
import { toItemRow } from "../curricula/curriculum-rows";
import { listFrameworks } from "../curricula/shared-curricula";
import { readCurriculumSheet } from "../curricula/sources/spreadsheet";
import { oweSchoolWork } from "../due/school-due";
import { startNamingTopics } from "../due/start-due-work";
import { localizedSchema } from "../places/place-schema";
import { holdUnclosedYear, readYear, saveYearRules } from "../years/saved-year";
import { changeSettings } from "./change-settings";
import { type FollowedCurriculum, chooseCurricula, listFollowed } from "./curriculum-choice";

const named = z.object({ key: z.string(), name: localizedSchema });

const ownSchema = z.object({
  counts: z.array(curriculumCountSchema),
  id: z.string(),
  name: z.string(),
  place: z.string().nullable(),
  publisherId: z.string(),
});

const yearOf = ({ yearId }: { yearId: string }) => ({ year: yearId });
const MAX_NAME = 80;
const MAX_ROWS = 10_000;
const ROWS_A_WRITE = 1000;

/** What each subject follows in each grade, and the curricula this school brought. */
export const seeCurricula = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ yearId: uuidSchema() }),
  name: "seeCurricula",
  output: z.object({
    followed: z.array(
      z.object({ curriculum: z.string().nullable(), grade: z.string(), subject: z.string() }),
    ),
    languages: z.array(z.string()),
    own: z.array(ownSchema),
    place: z.string(),
    schoolId: z.string(),
    stages: z.array(named.extend({ grades: z.array(named) })),
    state: z.enum(["draft", "open", "closed"]),
    subjects: z.array(named),
  }),
  run: async ({ db, school, target }) => {
    const { rules, state } = await readYear(db, target.id);

    return {
      followed: listFollowed(rules),
      languages: rules.languages,
      own: await listFrameworks(db, { schoolId: school.id }),
      place: school.place,
      schoolId: school.id,
      stages: rules.stages,
      state,
      subjects: rules.subjects,
    };
  },
  target: yearOf,
});

async function follow({
  chosen,
  db,
  schoolId,
  yearId,
}: {
  chosen: readonly FollowedCurriculum[];
  db: SchoolsDb;
  schoolId: string;
  yearId: string;
}) {
  const { id, rules } = await holdUnclosedYear(db, yearId);
  const curricula = chooseCurricula({ chosen, rules });
  await saveYearRules(db, { id, rules: { ...rules, curricula } });

  await changeSettings(db, {
    schoolId,
    toNext: ({ place }) => ({ place: { ...place, curricula } }),
  });

  return listFollowed(rules).filter(({ grade, subject }) =>
    chosen.some((one) => one.grade === grade && one.subject === subject),
  );
}

/** Which official curriculum a subject follows in some grades, or none. */
export const setYearCurriculum = defineSchoolChange({
  alsoChanges: ["classes", "teaching"],
  area: "settings",
  input: z.strictObject({
    curriculum: z.string().nullable(),
    grades: z.array(z.string()).min(1),
    subject: z.string(),
    yearId: uuidSchema(),
  }),
  name: "setYearCurriculum",
  output: z.object({}),
  run: async ({ db, school }, { curriculum, grades, subject, yearId }) => {
    const isKnown =
      curriculum === null ||
      (await db.query.curriculumFrameworks.findFirst({
        columns: { id: true },
        where: { publisherId: curriculum },
      })) !== undefined;

    if (!isKnown) {
      return refuse("notFound");
    }

    const before = await follow({
      chosen: grades.map((grade) => ({ curriculum, grade, subject })),
      db,
      schoolId: school.id,
      yearId,
    });

    return {
      after: { curriculum, grades, subject },
      before: { curriculum: before[0]?.curriculum ?? null, grades, subject },
      output: {},
    };
  },
  target: yearOf,
});

const column = z.int().min(0);

export const sheetSchema = z.strictObject({
  columns: z.strictObject({
    code: column.optional(),
    grade: column,
    parent: column.optional(),
    subject: column.optional(),
    text: column,
  }),
  rows: z.array(z.array(z.string())).min(1).max(MAX_ROWS),
  /** Whose items they are when no column says it. */
  subject: z.string().optional(),
});

/** Reads a school's own list for its year, with the rows nobody could read. */
function readOwnSheet({
  sheet: { columns, rows, subject },
  year,
}: {
  sheet: z.output<typeof sheetSchema>;
  year: Pick<Awaited<ReturnType<typeof readYear>>["rules"], "stages" | "subjects">;
}) {
  const { items, problems } = readCurriculumSheet({
    columns,
    rows,
    stages: year.stages,
    subjects: year.subjects,
  });

  return {
    items: items.map((item) =>
      item.subjects.length === 0 && subject ? { ...item, subjects: [subject] } : item,
    ),
    problems,
  };
}

/** What a school's own list would bring, before it's saved. */
export const previewOwnCurriculum = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ sheet: sheetSchema, yearId: uuidSchema() }),
  name: "previewOwnCurriculum",
  output: z.object({
    items: z.number(),
    problems: z.array(
      z.object({
        problem: z.enum(["no-text", "unknown-grade"]),
        row: z.number(),
        value: z.string(),
      }),
    ),
    /** Items no column and no choice gives a subject. */
    withoutSubject: z.number(),
  }),
  run: async ({ db }, { sheet, yearId }) => {
    const { rules } = await readYear(db, yearId);
    const { items, problems } = readOwnSheet({ sheet, year: rules });
    const teachable = items.filter((item) => item.teachable);

    return {
      items: teachable.length,
      problems,
      withoutSubject: teachable.filter(({ subjects }) => subjects.length === 0).length,
    };
  },
  target: yearOf,
});

/** A school's own curriculum. Nobody outside it ever reads it, and the subjects in it follow it from now on. */
export const bringCurriculum = defineSchoolChange({
  alsoChanges: ["classes", "teaching"],
  area: "settings",
  input: z.strictObject({
    name: z.string().trim().min(1).max(MAX_NAME),
    sheet: sheetSchema,
    yearId: uuidSchema(),
  }),
  name: "bringCurriculum",
  output: z.object({ items: z.number() }),
  run: async ({ db, now, school }, { name, sheet, yearId }) => {
    const { rules } = await holdUnclosedYear(db, yearId);
    const { items } = readOwnSheet({ sheet, year: rules });
    const teachable = items.filter((item) => item.teachable);

    if (teachable.length === 0 || teachable.some(({ subjects }) => subjects.length === 0)) {
      return refuse(teachable.length === 0 ? "empty" : "noSubject");
    }

    const taken = await db.query.curriculumFrameworks.findFirst({
      columns: { id: true },
      where: { name, schoolId: school.id },
    });

    if (taken) {
      return refuse("nameTaken");
    }

    const publisherId = randomUUIDv7();

    const { id: frameworkId } = foundRow(
      await db
        .insert(tables.curriculumFrameworks)
        .values({
          language: rules.languages[0] ?? "en",
          name,
          publisher: school.name,
          publisherId,
          textUse: "thisSchool",
          version: toIsoDay(now),
        })
        .returning({ id: tables.curriculumFrameworks.id }),
    );

    const ids = new Map(items.map(({ id }) => [id, randomUUIDv7()] as const));

    const rows = items.map((item) => ({
      ...toItemRow({ frameworkId, ids, item }),
      id: ids.get(item.id) ?? "",
    }));

    await chunk(rows, ROWS_A_WRITE).reduce(async (earlier, batch) => {
      await earlier;
      await db.insert(tables.curriculumItems).values(batch);
    }, Promise.resolve());

    const chosen = teachable.flatMap(({ grades, subjects }) =>
      grades.flatMap((grade) =>
        subjects.map((subject) => ({ curriculum: publisherId, grade, subject })),
      ),
    );

    await follow({ chosen, db, schoolId: school.id, yearId });
    await oweSchoolWork(db, { dueAt: now, kind: "nameTopics", rowId: frameworkId });

    return {
      after: { items: teachable.length, name },
      before: null,
      output: { items: teachable.length },
    };
  },
  starts: () => startNamingTopics(),
  target: yearOf,
});

/** Takes out a curriculum the school brought. What followed it follows none until someone says. */
export const removeOwnCurriculum = defineSchoolChange({
  alsoChanges: ["classes", "teaching"],
  area: "settings",
  input: z.strictObject({ frameworkId: uuidSchema(), yearId: uuidSchema() }),
  name: "removeOwnCurriculum",
  output: z.object({}),
  run: async ({ db, school }, { frameworkId, yearId }) => {
    const framework = await db.query.curriculumFrameworks.findFirst({
      columns: { name: true, publisherId: true },
      where: { id: frameworkId, schoolId: school.id },
    });

    if (!framework) {
      return refuse("notFound");
    }

    const { rows: taught } = await db.execute<{ id: string }>(sql`
      SELECT class_sessions.id FROM class_sessions
      JOIN curriculum_items ON curriculum_items.id = ANY(class_sessions.taught_item_ids)
      WHERE curriculum_items.framework_id = ${frameworkId}::uuid LIMIT 1`);

    if (taught.length > 0) {
      return refuse("inUse");
    }

    const { rules } = await readYear(db, yearId);

    const chosen = listFollowed(rules)
      .filter(({ curriculum }) => curriculum === framework.publisherId)
      .map((row) => ({ ...row, curriculum: null }));

    await follow({ chosen, db, schoolId: school.id, yearId });

    foundRow(
      await db
        .delete(tables.curriculumFrameworks)
        .where(eq(tables.curriculumFrameworks.id, frameworkId))
        .returning({ id: tables.curriculumFrameworks.id }),
    );

    return { after: { name: null }, before: { name: framework.name }, output: {} };
  },
  target: yearOf,
});
