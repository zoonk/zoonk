import "server-only";
import {
  type ReportCommentFact,
  toReportComment,
} from "@zoonk/ai/tasks/schools/report-comment-checks";
import { writeReportComment } from "@zoonk/ai/tasks/schools/write-report-comment";
import { eq, matching, tables } from "@zoonk/db";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { takeTry } from "../access/daily-tries";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { askForTeacher } from "../ai/ask-about-student";
import { type TakenWork, finishSchoolWork, takeDueSchoolWork } from "../due/school-due";
import { type Scale } from "../places/place-schema";
import { isMarked, showMark, toNumber } from "../places/scale-values";
import { findColumnScale } from "./book-cell";
import { type ColumnKind } from "./cell";
import { readMarkBook } from "./read-mark-book";
import { type ReportFact, readReportFacts, saysWhatAbout } from "./report-facts";

const KIND = "draftComment";
/** A whole class at once, with room for another's. */
const MOST_AT_ONCE = 80;
/** After this it stays empty for the teacher, so a model that can't answer isn't paid again and again. */
const MOST_TRIES = 3;
/** For one student in one subject, however often their teacher asks again. */
const MOST_A_DAY = 20;

type Draft = Pick<TakenWork, "rowId" | "schoolId" | "tries">;

export async function takeCommentsToDraft(now: Date): Promise<Draft[]> {
  const taken = await takeDueSchoolWork({ kind: KIND, limit: MOST_AT_ONCE, now });
  return taken.map(({ rowId, schoolId, tries }) => ({ rowId, schoolId, tries }));
}

/** The facts of one student's term. Null when nothing is owed anymore. */
async function readToDraft({
  db,
  now,
  rowId,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  rowId: string;
  school: SchoolFacts;
}) {
  const row = await db.query.termResults.findFirst({
    where: { id: rowId },
    with: { enrollment: { with: { person: true } } },
  });

  // The teacher kept their own words meanwhile, so nobody owes this one anymore.
  const isOwed = await db.$count(tables.schoolDues, matching.schoolDues({ kind: KIND, rowId }));

  if (!row?.classSubjectId || !row.termKey || isOwed === 0) {
    return null;
  }

  const { classId, classSubjectId, enrollment, enrollmentId, termKey } = row;

  const book = await readMarkBook({ classId, classSubjectIds: [classSubjectId], db, now, school });
  const term = book.rules.terms.find(({ key }) => key === termKey);
  const [subject] = book.subjects;
  const student = book.students.find(({ personId }) => personId === enrollment.personId);

  if (!term || !subject || !student) {
    return null;
  }

  const { personId } = student;

  const facts = await readReportFacts({
    book,
    classSubjectId,
    db,
    now,
    personIds: [personId],
    subjectKey: subject.key,
    term,
  });

  const { calledName, familyName, givenName } = enrollment.person;
  const grades = book.rules.stages.flatMap(({ grades: every }) => every);

  return {
    age: grades.find(({ key }) => key === student.gradeKey)?.age ?? null,
    earlier: row.commentDraft ?? row.comment,
    enrollmentId,
    facts: facts.get(personId) ?? [],
    language: book.rules.languages[0] ?? "en",
    name: calledName ?? givenName,
    names: [calledName, givenName, familyName].flatMap((name) => name ?? []),
    scaleOf: (kind: ColumnKind) => findColumnScale(book.rules, student, kind),
  };
}

function sayMark({
  fact: { from, value },
  language,
  scale,
}: {
  fact: Extract<ReportFact, { is: "mark" }>;
  language: string;
  scale: Scale | null;
}): string {
  if (from) {
    return `${from.points.toLocaleString(language)} / ${from.outOf.toLocaleString(language)}`;
  }

  if (!isMarked(scale)) {
    return String(value);
  }

  const { label, number } = showMark({ language, scale, value: toNumber({ scale, value }) });
  const best = scale.kind === "number" && (scale.better === "higher" ? scale.max : scale.min);
  return [number, label, best !== false && `(best: ${best})`].filter(Boolean).join(" ");
}

function toPromptFacts({
  facts,
  language,
  scaleOf,
  skills,
}: {
  facts: readonly ReportFact[];
  language: string;
  scaleOf: (kind: ColumnKind) => Scale | null;
  skills: ReadonlyMap<string, string>;
}): ReportCommentFact[] {
  return facts.flatMap((fact): ReportCommentFact[] => {
    if (fact.is === "mark") {
      const result = sayMark({ fact, language, scale: scaleOf(fact.kind) });

      return fact.kind === "homework"
        ? [{ count: result, id: fact.id, is: "homework" }]
        : [{ id: fact.id, is: "mark", result, title: fact.title }];
    }

    const name = skills.get(fact.skillId);
    const day = fact.on && new Date(fact.on);

    const month = day && day.toLocaleDateString(language, { month: "long", timeZone: "UTC" });

    return name ? [{ how: fact.how, id: fact.id, is: "skill", month: month || null, name }] : [];
  });
}

/**
 * Writes one draft that a teacher asked for, if a model may still read about this student.
 */
export async function draftComment({ rowId, schoolId, tries }: Draft): Promise<void> {
  const now = new Date();

  const found = await workInSchool(schoolId, ({ db, school }) =>
    readToDraft({ db, now, rowId, school }),
  );

  const finish = (commentDraft: string | null) =>
    workInSchool(schoolId, async ({ db }) => {
      const isOwed = await finishSchoolWork(db, { kind: KIND, rowId });

      if (isOwed && commentDraft) {
        await db
          .update(tables.termResults)
          .set({ commentDraft })
          .where(eq(tables.termResults.id, rowId));
      }
    });

  if (!found || !saysWhatAbout(found.facts) || tries > MOST_TRIES) {
    await finish(null);
    return;
  }

  const { age, earlier, enrollmentId, language, name, names, scaleOf } = found;

  const rows = await getSkillNameRows(
    toIdKey(found.facts.map((fact) => (fact.is === "skill" ? fact.skillId : null))),
  );

  const facts = toPromptFacts({
    facts: found.facts,
    language,
    scaleOf,
    skills: new Map(rows.map((row) => [row.id, row.name])),
  });

  if (!(await takeTry({ key: `school-comment:${rowId}`, limit: MOST_A_DAY }))) {
    await finish(null);
    return;
  }

  const written = await askForTeacher({
    ask: () =>
      writeReportComment({
        age,
        analytics: { contentScope: "personal" },
        earlier,
        facts,
        language,
        names,
      }),
    enrollmentId,
    schoolId,
    tool: "comments",
  });

  if (!written) {
    await finish(null);
    return;
  }

  const text = toReportComment({ draft: written.data, facts, name });

  if (!text) {
    throw new Error("The draft had nothing its facts back.");
  }

  await finish(text);
}
