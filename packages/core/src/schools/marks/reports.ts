import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { isAiToolOn } from "../ai/ai-tools";
import { mayTeacherUseAi } from "../ai/may-use-ai";
import { nameCourse } from "../classes/name-courses";
import { shownNameSchema } from "../day/see-class";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { startDraftingComments } from "../due/start-due-work";
import { REPORT_WORK } from "../families/tell-report";
import { isForGrownUps } from "../places/grown-ups";
import { localizedSchema, scaleSchema } from "../places/place-schema";
import { whySchema } from "./change-closed";
import { findTerm, findTermToFinish, holdSubject, saveResult } from "./hold-subject";
import { listScales } from "./paper-facts";
import { readMarkBook } from "./read-mark-book";
import { readReportFacts, reportFactSchema, saysWhatAbout } from "./report-facts";

const MAX_COMMENT = 1500;
const ofTerm = z.strictObject({ classSubjectId: uuidSchema(), termKey: z.string() });

export const REPORT_STATES = ["done", "draft", "empty", "writing"] as const;

const reportSchema = z.object({
  enrollmentId: z.string(),
  facts: z.array(reportFactSchema),
  gradeKey: z.string(),
  name: shownNameSchema,
  personId: z.string(),
  /** A draft nobody read yet isn't on any report. */
  state: z.enum(REPORT_STATES),
  text: z.string(),
});

/** A teacher alone drafts with AI about grown-ups alone, once our team let them in. */
const mayDraft = ({ admitsStudents, keepsRecords, settings }: SchoolFacts) =>
  keepsRecords || (admitsStudents && isForGrownUps(settings.place));

const reportsSchema = z.object({
  /** The school lets a teacher ask AI for a first draft. */
  canDraft: z.boolean(),
  classId: z.string(),
  className: z.string(),
  classSubjectId: z.string(),
  /** By grade: what its habits of work are marked on. */
  habitScales: z.record(z.string(), scaleSchema),
  languages: z.array(z.string()),
  mayWrite: z.boolean(),
  scales: z.record(z.string(), scaleSchema),
  /** The names of the skills the facts are about. */
  skills: z.record(z.string(), z.string()),
  students: z.array(reportSchema),
  subjectKey: z.string(),
  subjectName: localizedSchema,
  termKey: z.string(),
  termName: localizedSchema,
});

/** Rows whose draft was asked for and isn't written yet. */
async function readWriting(db: SchoolsDb, rowIds: readonly string[]): Promise<Set<string>> {
  const dues = await db.query.schoolDues.findMany({
    columns: { rowId: true },
    where: { kind: "draftComment", rowId: { in: [...rowIds] } },
  });

  return new Set(dues.map(({ rowId }) => rowId));
}

function toState({
  comment,
  draft,
  isWriting,
}: {
  comment: string | null;
  draft: string | null;
  isWriting: boolean;
}): (typeof REPORT_STATES)[number] {
  if (isWriting) {
    return "writing";
  }

  if (draft) {
    return "draft";
  }

  return comment ? "done" : "empty";
}

/** What a teacher writes about each student for a term's report, with what the term's record says beside it. */
export const seeReports = defineSchoolRead({
  area: "marks",
  complete: async (seen) => {
    const skillIds = seen.students.flatMap(({ facts }) =>
      facts.flatMap((fact) => (fact.is === "skill" ? [fact.skillId] : [])),
    );

    const [named, skills] = await Promise.all([
      nameCourse(seen),
      getSkillNameRows(toIdKey(skillIds)),
    ]);

    return { ...named, skills: Object.fromEntries(skills.map(({ id, name }) => [id, name])) };
  },
  /** The term being finished, when none is named. */
  input: ofTerm.extend({ termKey: z.string().nullable() }),
  name: "seeReports",
  output: reportsSchema,
  run: async ({ db, may, now, school, target }, { classSubjectId, termKey }) => {
    const book = await readMarkBook({
      classId: target.classId ?? "",
      classSubjectIds: [classSubjectId],
      db,
      now,
      school,
    });

    const { rules, year } = book;
    const [subject = { key: "", name: {} }] = book.subjects;

    const term =
      rules.terms.find(({ key }) => key === termKey) ??
      findTermToFinish({ book, subjectKey: subject.key });

    const place = { subjectKey: subject.key, termKey: term?.key ?? "" };

    const students = book.students
      .map((student) => ({ ...student, term: book.termOf(student.personId, place) }))
      .filter((student) => student.term.isOurs && student.term.where === "here");

    const facts = term
      ? await readReportFacts({
          book,
          classSubjectId,
          db,
          now,
          personIds: students.map(({ personId }) => personId),
          subjectKey: subject.key,
          term,
        })
      : new Map<string, never[]>();

    const writing = await readWriting(
      db,
      students.flatMap((student) => student.term.resultId ?? []),
    );

    const mayWrite = year.state !== "closed" && may("change", "marks");

    return {
      ...listScales(book),
      canDraft: mayWrite && mayDraft(school) && isAiToolOn(school, "comments"),
      classId: book.classId,
      className: book.className,
      classSubjectId,
      languages: rules.languages,
      mayWrite,
      skills: {},
      students: students.map(({ enrollmentId, gradeKey, name, personId, term: own }) => ({
        enrollmentId,
        facts: facts.get(personId) ?? [],
        gradeKey,
        name,
        personId,
        state: toState({ ...own, isWriting: writing.has(own.resultId ?? "") }),
        text: own.draft ?? own.comment ?? "",
      })),
      subjectKey: subject.key,
      subjectName: subject.name,
      termKey: term?.key ?? "",
      termName: term?.name ?? {},
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/**
 * The teacher's own words for one student's report, written by them or read and kept. Once a closed term was
 * shared they change as a mark in it does: someone above, a reason and a second step. They're never taken out.
 */
export const saveComment = defineSchoolChange({
  alsoChanges: ["results"],
  area: "marks",
  input: ofTerm.extend({
    enrollmentId: uuidSchema(),
    text: z.string().trim().max(MAX_COMMENT),
    /** Only for a report that was shared already. */
    why: whySchema.optional(),
  }),
  name: "saveComment",
  needsSecondStep: ({ why }) => why !== undefined,
  output: z.object({}),
  run: async (
    { db, may, now, school, target },
    { classSubjectId, enrollmentId, termKey, text, why },
  ) => {
    const { classId } = target;
    const { book, subjectKey } = await holdSubject({ classId, classSubjectId, db, now, school });
    findTerm(book, termKey);

    const student =
      book.students.find((one) => one.enrollmentId === enrollmentId) ?? refuse("notFound");

    const term = book.termOf(student.personId, { subjectKey, termKey });

    // Somebody who moved in the term has their new class's words.
    if (!term.isOurs) {
      return refuse("notFound");
    }

    const isShared = Boolean(term.closedAt && term.studentSeesAt);

    if (isShared && !may("see", "results")) {
      return refuse("alreadySeen");
    }

    if (isShared && !why) {
      return refuse("whyNeeded");
    }

    if (term.closedAt && term.comment && !text) {
      return refuse("termClosed");
    }

    const rowId = await saveResult(db, {
      classId: book.classId,
      data: { comment: text || null, commentDraft: text ? null : term.draft },
      place: { classSubjectId, enrollmentId: term.enrollmentId, termKey },
    });

    // Their own words are here, so a draft still on its way has nothing to do.
    await finishSchoolWork(db, { kind: "draftComment", rowId });

    // The word their family already has carries what teachers wrote, so it's written again.
    if (isShared) {
      await oweSchoolWork(db, { dueAt: now, kind: REPORT_WORK, rowId });
    }

    return {
      after: { comment: text, enrollmentId, ...(why && { why }) },
      before: { comment: term.comment ?? "", enrollmentId },
      output: {},
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/**
 * Asks AI for a first draft, for one student or for everyone who has none. The gate is asked for each: a
 * family's no leaves that student for the teacher to write. The writing itself is owed, never done here.
 */
export const draftComments = defineSchoolChange({
  area: "marks",
  input: ofTerm.extend({
    /** One student's again, whatever it says now. Null for everyone still without words. */
    enrollmentId: uuidSchema().nullable(),
  }),
  name: "draftComments",
  output: z.object({ asked: z.int() }),
  run: async ({ db, now, school, target }, { classSubjectId, enrollmentId, termKey }) => {
    const { classId } = target;
    const { book, subjectKey } = await holdSubject({ classId, classSubjectId, db, now, school });
    const term = findTerm(book, termKey);

    const wanted = book.students.filter(({ enrollmentId: id, hasLeft, personId }) => {
      const { comment, draft, isOurs, studentSeesAt, where } = book.termOf(personId, {
        subjectKey,
        termKey,
      });

      const isNext = enrollmentId ? id === enrollmentId : !hasLeft && !comment && !draft;
      return isNext && isOurs && where === "here" && studentSeesAt === null;
    });

    const facts = await readReportFacts({
      book,
      classSubjectId,
      db,
      now,
      personIds: wanted.map(({ personId }) => personId),
      subjectKey,
      term,
    });

    const asked: string[] = [];

    for (const student of wanted) {
      const gate = { db, enrollmentId: student.enrollmentId, school, tool: "comments" } as const;

      // With nothing of their own in the record, a comment would fit anyone, so none is asked for.
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      if (saysWhatAbout(facts.get(student.personId) ?? []) && (await mayTeacherUseAi(gate))) {
        // oxlint-disable-next-line no-await-in-loop -- See above.
        const rowId = await saveResult(db, {
          classId: book.classId,
          // Words the teacher kept stay on the report until they keep others.
          data: {},
          place: {
            classSubjectId,
            enrollmentId: book.termOf(student.personId, { subjectKey, termKey }).enrollmentId,
            termKey,
          },
        });

        // oxlint-disable-next-line no-await-in-loop -- See above.
        await oweSchoolWork(db, { dueAt: now, kind: "draftComment", rowId });
        asked.push(student.name.full);
      }
    }

    return asked.length === 0
      ? refuse("nothingToDraft")
      : { after: { students: asked.length }, before: null, output: { asked: asked.length } };
  },
  starts: () => startDraftingComments(),
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
