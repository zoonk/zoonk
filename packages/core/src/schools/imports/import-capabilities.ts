import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { getRoleAccess } from "../access/roles";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { findOrOpenYear } from "../schools/open-first-year";
import { type ImportContent, answersSchema, openContent, sealContent } from "./import-content";
import { type ListAnswers, NO_ANSWERS } from "./list-contract";
import { saveList } from "./save-list";
import { type MadeRows } from "./saving";
import { UNDO_DAYS } from "./see-import";
import { understandImport } from "./understand-import";
import { undoList } from "./undo-list";

const MAX_NAME = 200;
/** The largest list takes a few seconds, and more on a busy day. */
const WHOLE_SCHOOL_MS = 45_000;

const importId = z.strictObject({ importId: uuidSchema(), schoolId: uuidSchema() });
const target = ({ schoolId }: { schoolId: string }) => ({ school: schoolId });

const madeSchema = z.object({
  classes: z.array(z.string()),
  contacts: z.array(z.string()),
  enrollments: z.array(z.string()),
  guardians: z.array(z.string()),
  people: z.array(z.string()),
  roles: z.array(z.string()),
  subjects: z.array(z.string()),
}) satisfies z.ZodType<MadeRows>;

/** Makes room for one list, so whoever may not bring people never has a file read for them. */
export const startImport = defineSchoolChange({
  area: "people",
  input: z.strictObject({ fileName: z.string().trim().max(MAX_NAME), schoolId: uuidSchema() }),
  name: "startImport",
  output: z.object({
    importId: z.string(),
    keepsRecords: z.boolean(),
    place: z.string(),
    settings: z.custom<SchoolFacts["settings"]["place"]>((value) => typeof value === "object"),
  }),
  run: async ({ actor, db, school }, { fileName }) => {
    const row = await db.schoolImport.create({
      data: { content: "", fileName, startedById: actor.personId },
    });

    return {
      after: { fileName, importId: row.id },
      before: null,
      output: {
        importId: row.id,
        keepsRecords: school.keepsRecords,
        place: school.place,
        settings: school.settings.place,
      },
    };
  },
  target,
});

const sheetsSchema = z.array(
  z.strictObject({ name: z.string().nullable(), rows: z.array(z.array(z.string())) }),
);

/** The list as `keepNeeded` left it: nothing here is more than the school may keep. */
export const fillImport = defineSchoolChange({
  area: "people",
  input: importId.extend({
    chosen: z.record(
      z.string(),
      z.custom<ImportContent["chosen"][string]>((value) => typeof value === "object"),
    ),
    leftOut: z.array(z.string()),
    sheets: sheetsSchema,
  }),
  name: "fillImport",
  output: z.object({}),
  run: async ({ db }, { chosen, importId: id, leftOut, sheets }) => {
    const { count } = await db.schoolImport.updateMany({
      data: {
        content: sealContent({ answers: NO_ANSWERS, chosen, filled: [], leftOut, sheets }),
        state: "asking",
      },
      where: { id, state: "reading" },
    });

    return count === 1 ? { after: { importId: id }, before: null, output: {} } : refuse("notFound");
  },
  target,
});

const count = z.number();

function addAnswers(old: ListAnswers, given: Partial<ListAnswers>): ListAnswers {
  return {
    classForRest: given.classForRest ?? old.classForRest,
    classes: { ...old.classes, ...given.classes },
    rows: { ...old.rows, ...given.rows },
    samePerson: { ...old.samePerson, ...given.samePerson },
  };
}

/** Answers one doubt or several. What the history keeps is that they were answered, never a name. */
export const answerImport = defineSchoolChange({
  area: "people",
  input: importId.extend({ answers: answersSchema.partial() }),
  name: "answerImport",
  output: z.object({}),
  run: async ({ db }, { answers, importId: id }) => {
    const [row] = await db.$queryRaw<{ content: string }[]>`
      SELECT content FROM school_imports WHERE id = ${id}::uuid AND state = 'asking' FOR UPDATE`;

    if (!row) {
      return refuse("notFound");
    }

    const content = openContent(row.content);

    await db.schoolImport.update({
      data: { content: sealContent({ ...content, answers: addAnswers(content.answers, answers) }) },
      where: { id },
    });

    return { after: { importId: id }, before: null, output: {} };
  },
  target,
});

export const saveImport = defineSchoolChange({
  alsoChanges: ["classes", "contacts", "custody", "roles", "settings"],
  area: "people",
  input: importId,
  name: "saveImport",
  output: z.object({ classes: count, people: count }),
  run: async ({ actor, db, now, school }, { importId: id }) => {
    // Two taps wait here for each other, and the second finds it saved.
    const [row] = await db.$queryRaw<{ content: string }[]>`
      SELECT content FROM school_imports WHERE id = ${id}::uuid AND state = 'asking' FOR UPDATE`;

    if (!row) {
      return refuse("notFound");
    }

    const content = openContent(row.content);
    const { list, place } = await understandImport({ content, db, now, school });

    if (list.doubts.classes.length > 0) {
      return refuse("classWithoutGrade");
    }

    const access = getRoleAccess({
      changes: Object.fromEntries(
        Object.entries(school.settings.roles).map(([role, change]) => [role, change.access]),
      ),
      role: actor.role,
    });

    const { filled, made } = await saveList({
      canGiveRoles: access.roles === "change",
      db,
      keepsRecords: school.keepsRecords,
      list,
      place,
      today: getSchoolDay({ now, timeZone: school.timeZone }),
      year: await findOrOpenYear({ db, now, school }),
    });

    await db.schoolImport.update({
      data: {
        content: sealContent({ ...content, filled }),
        made,
        savedAt: new Date(),
        state: "saved",
      },
      where: { id },
    });

    const output = { classes: made.classes.length, people: made.people.length };
    return { after: { importId: id, ...output }, before: null, output };
  },
  target,
  timeout: WHOLE_SCHOOL_MS,
});

export const undoImport = defineSchoolChange({
  alsoChanges: ["classes", "contacts", "custody", "roles", "settings"],
  area: "people",
  input: importId,
  name: "undoImport",
  output: z.object({ kept: count, removed: count }),
  run: async ({ db, now }, { importId: id }) => {
    const [row] = await db.$queryRaw<{ content: string; made: unknown; savedAt: Date }[]>`
      SELECT content, made, saved_at AS "savedAt" FROM school_imports
      WHERE id = ${id}::uuid AND state = 'saved' FOR UPDATE`;

    if (!row || now.getTime() > row.savedAt.getTime() + UNDO_DAYS * MS_PER_DAY) {
      return refuse("tooLate");
    }

    const { filled } = openContent(row.content);

    const output = await undoList({
      db,
      filled,
      made: madeSchema.parse(row.made),
      savedAt: row.savedAt,
    });

    await db.schoolImport.update({ data: { content: "", state: "undone" }, where: { id } });
    return { after: { importId: id, ...output }, before: null, output };
  },
  target,
  timeout: WHOLE_SCHOOL_MS,
});
