import { eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { TTS_SUPPORTED_LANGUAGE_CODES } from "@zoonk/utils/languages";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readAdultLanguages } from "../../library/courses/load-language-path";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { isLetInAlone } from "../access/lets-in";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { lockRecords, readHeld } from "../data/hold-records";
import { hasLessons } from "../plans/school-plan";
import { findSchoolPlace } from "../schools/school-place";
import { findOrOpenYear } from "../years/first-year";
import { holdUnclosedYear, holdYears } from "../years/saved-year";
import { duolingoRow, isName } from "./duolingo";
import { namesHeld, oweForgetting } from "./forget-list";
import { answersSchema, chosenSchema, openContent, sealContent } from "./import-content";
import { keepAnswers, keepLines, keepNeeded } from "./keep-needed";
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
  studentEmails: z.array(z.string()),
  subjects: z.array(z.string()),
}) satisfies z.ZodType<MadeRows>;

/** Makes room for one list, so whoever may not bring people never has a file read for them. */
export const startImport = defineSchoolChange({
  area: "people",
  input: z.strictObject({ fileName: z.string().trim().max(MAX_NAME), schoolId: uuidSchema() }),
  name: "startImport",
  output: z.object({
    importId: z.string(),
    keepsEmails: z.boolean(),
    keepsRecords: z.boolean(),
    place: z.string(),
    settings: z.custom<SchoolFacts["settings"]["place"]>((value) => typeof value === "object"),
  }),
  run: async ({ actor, db, now, school }, { fileName }) => {
    const row = foundRow(
      await db
        .insert(tables.schoolImports)
        .values({ content: "", fileName, startedById: actor.personId })
        .returning(),
    );

    await oweForgetting(db, { importId: row.id, now });

    return {
      after: { fileName, importId: row.id },
      before: null,
      output: {
        importId: row.id,
        keepsEmails: isLetInAlone(school),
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

/** Keeps only what the school may, whatever is sent: `keepNeeded` again, on what it already left. */
export const fillImport = defineSchoolChange({
  area: "people",
  input: importId.extend({
    chosen: chosenSchema,
    duolingo: z.array(duolingoRow).optional(),
    leftOut: z.array(z.string()),
    sheets: sheetsSchema,
  }),
  name: "fillImport",
  output: z.object({}),
  run: async ({ db, school }, { chosen, duolingo: lines, importId: id, leftOut, sheets }) => {
    const { keepsRecords } = school;
    const place = findSchoolPlace(school);
    const keepsEmails = isLetInAlone(school);
    const kept = keepNeeded({ chosen, keepsEmails, keepsRecords, place, sheets });

    const content = {
      answers: NO_ANSWERS,
      chosen,
      duolingo: lines && keepLines({ keepsRecords, lines, place }),
      filled: [],
      leftOut: [...new Set([...leftOut, ...kept.leftOut])],
      sheets: kept.sheets,
    };

    const count =
      (
        await db
          .update(tables.schoolImports)
          .set({ content: sealContent(content), state: "asking" })
          .where(matching.schoolImports({ id, state: "reading" }))
      ).rowCount ?? 0;

    return count === 1 ? { after: { importId: id }, before: null, output: {} } : refuse("notFound");
  },
  target,
});

const count = z.number();

function addAnswers(old: ListAnswers, given: Partial<ListAnswers>): ListAnswers {
  // One line can have its name put right and its grade picked, one after the other.
  const rows = Object.entries(given.rows ?? {}).map(([id, said]) => {
    const isSaid = Object.entries(said).filter(([, value]) => value !== undefined);
    return [id, { ...old.rows[id], ...Object.fromEntries(isSaid) }] as const;
  });

  return {
    classForRest: given.classForRest ?? old.classForRest,
    classes: { ...old.classes, ...given.classes },
    emails: given.emails ?? old.emails,
    language: given.language ?? old.language,
    names: given.names ?? old.names,
    pairs: given.pairs ?? old.pairs,
    rows: { ...old.rows, ...Object.fromEntries(rows) },
    samePerson: { ...old.samePerson, ...given.samePerson },
    teaches: given.teaches ?? old.teaches,
  };
}

/** A list whose doubts are being answered. Two taps wait here for each other, and the second finds it saved. */
async function holdAsking(db: SchoolsDb, id: string) {
  const [row] = (
    await db.execute<{ content: string }>(sql`
    SELECT content FROM school_imports WHERE id = ${id}::uuid AND state = 'asking' FOR UPDATE`)
  ).rows;

  return row ? openContent(row.content) : refuse("notFound");
}

/** Answers one doubt or several. What the history keeps is that they were answered, never a name. */
export const answerImport = defineSchoolChange({
  area: "people",
  input: importId.extend({ answers: answersSchema.partial() }),
  name: "answerImport",
  output: z.object({}),
  run: async ({ db, school }, { answers: given, importId: id }) => {
    const content = await holdAsking(db, id);
    const answers = school.keepsRecords ? given : keepAnswers(given, findSchoolPlace(school));

    foundRow(
      await db
        .update(tables.schoolImports)
        .set({
          content: sealContent({ ...content, answers: addAnswers(content.answers, answers) }),
        })
        .where(eq(tables.schoolImports.id, id))
        .returning({ id: tables.schoolImports.id }),
    );

    return { after: { importId: id }, before: null, output: {} };
  },
  target,
});

export const saveImport = defineSchoolChange({
  alsoChanges: ["classes", "contacts", "custody", "roles", "settings"],
  area: "people",
  input: importId.extend({
    languages: z
      .record(
        z.string(),
        z
          .strictObject({
            reads: z.enum(SUPPORTED_LOCALES).optional(),
            to: z.enum(TTS_SUPPORTED_LANGUAGE_CODES),
          })
          .nullable(),
      )
      .optional(),
  }),
  load: ({ languages }) => (languages ? readAdultLanguages({}) : Promise.resolve([])),
  name: "saveImport",
  needsSecondStepIn: ({ keepsRecords }) => keepsRecords,
  output: z.object({ classes: count, people: count }),
  run: async ({ db, loaded, may, mayUntil, now, school }, { importId: id, languages }) => {
    const content = await holdAsking(db, id);
    // Before who's there is read, so of two lists saved at once the second finds the first one's students.
    const year = await findOrOpenYear({ db, now, school });
    await holdUnclosedYear(db, year.id);

    const { list, place } = await understandImport({ content, db, now, school });

    if (list.doubts.classes.length > 0) {
      return refuse("classWithoutGrade");
    }

    if (list.doubts.pair || list.doubts.sharedName || list.doubts.grades.length > 0) {
      return refuse("whichGrade");
    }

    const isLanguageMissing =
      hasLessons(school.plan) && !list.classes.every(({ key }) => languages && key in languages);

    if (content.duolingo && isLanguageMissing) {
      return refuse("whichLanguage");
    }

    const { filled, lines, made } = await saveList({
      can: {
        contacts: may("change", "contacts"),
        custody: may("change", "custody"),
        // They come for good, so whoever gives roles until a day gives none of these.
        roles: mayUntil(null)("change", "roles"),
      },
      db,
      duolingo: content.duolingo && {
        languages: hasLessons(school.plan) && languages ? languages : {},
        loaded,
      },
      keepsRecords: school.keepsRecords,
      list,
      now,
      place,
      school,
      schoolId: school.id,
      teaches: school.kind === "solo" ? (content.answers.teaches ?? []) : null,
      today: getSchoolDay({ now, timeZone: school.timeZone }),
      year,
    });

    // What a teacher alone kept until somebody said whose it is: a younger student's, or a family's. Our team may have
    // stopped them since the list was read, so it asks what the school keeps and not whether its students get in.
    const { sheets } = school.keepsRecords
      ? content
      : keepNeeded({ ...content, keepsEmails: false, keepsRecords: false, place });

    // By now somebody said whose each line is, so what an account called itself has nothing left to answer.
    const duolingo = school.keepsRecords
      ? content.duolingo
      : content.duolingo?.map((line) => (isName(line) ? line : { ...line, name: "" }));

    foundRow(
      await db
        .update(tables.schoolImports)
        .set({
          content: sealContent({ ...content, duolingo, filled, lines, sheets }),
          made,
          savedAt: new Date(),
          state: "saved",
        })
        .where(eq(tables.schoolImports.id, id))
        .returning({ id: tables.schoolImports.id }),
    );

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
  needsSecondStepIn: ({ keepsRecords }) => keepsRecords,
  output: z.object({ kept: count, removed: count }),
  run: async ({ db, may, now, school }, { importId: id }) => {
    await lockRecords(db, school.id);
    const held = await readHeld(db, { now, schoolId: school.id });

    if (held.everyone) {
      return refuse("held");
    }

    const [row] = (
      await db.execute<{ content: string; made: unknown; savedAt: Date }>(sql`
      SELECT content, made, saved_at AS "savedAt" FROM school_imports
      WHERE id = ${id}::uuid AND state = 'saved' FOR UPDATE`)
    ).rows;

    if (!row || now.getTime() > row.savedAt.getTime() + UNDO_DAYS * MS_PER_DAY) {
      return refuse("tooLate");
    }

    const { filled } = openContent(row.content);
    const made = madeSchema.parse(row.made);

    const areas = [
      made.contacts.length + made.studentEmails.length > 0 && ("contacts" as const),
      made.guardians.length > 0 && ("custody" as const),
      made.roles.length > 0 && ("roles" as const),
    ].filter((area) => area !== false);

    if (!areas.every((area) => may("change", area))) {
      return refuse("notYours");
    }

    const years = await db.query.schoolYears.findMany({
      columns: { id: true },
      where: {
        classes: {
          OR: [
            { id: { in: [...made.classes] } },
            { enrollments: { id: { in: [...made.enrollments] } } },
          ],
        },
      },
    });

    const states = await holdYears(
      db,
      years.map(({ id: yearId }) => yearId),
    );

    if ([...states.values()].includes("closed")) {
      return refuse("yearClosed");
    }

    const output = await undoList({ db, filled, heldIds: held.ids, made, savedAt: row.savedAt });

    // What a list says of somebody is a record too.
    const isKept = await namesHeld(db, { content: row.content, held });

    foundRow(
      await db
        .update(tables.schoolImports)
        .set({ ...(!isKept && { content: "" }), state: "undone" })
        .where(eq(tables.schoolImports.id, id))
        .returning({ id: tables.schoolImports.id }),
    );

    return { after: { importId: id, ...output }, before: null, output };
  },
  target,
  timeout: WHOLE_SCHOOL_MS,
});
