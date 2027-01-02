import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { askApiForFile } from "../../follow-ups/ask-api";
import { askSchoolNow } from "../access/run-school-capability";
import { getSchoolCaller } from "../access/who";
import { workInSchool } from "../access/work-in-school";
import { nameCourses } from "../classes/name-courses";
import { readCrest } from "../schools/read-crest";
import { type PaperFacts } from "./paper-facts";
import { seePapers } from "./papers";
import { readClassPapers } from "./read-class-papers";
import { type ReportCardContent, toReportCard } from "./report-card";
import { readSharedMarks, seeSharedMarks } from "./shared-marks";

const MOST_CLASSES = 60;
/** Four hundred cards take under half a minute, and a school's connection may be slow. */
const LIMIT_MS = 240_000;

/** What crosses to the API: ids, never a mark. It reads the records again, with nobody's word for them. */
export const papersToPrintSchema = z.strictObject({
  classIds: z.array(uuidSchema()).min(1).max(MOST_CLASSES),
  schoolId: uuidSchema(),
  /** With 2, each card starts on a sheet of its own. */
  sides: z.union([z.literal(1), z.literal(2)]),
  /** The whole year when it's null. */
  termKey: z.string().nullable(),
});

export type PapersToPrint = z.output<typeof papersToPrintSchema>;

/** One child's, with what the school shared alone. */
export const sharedPaperToPrintSchema = z.strictObject({
  audience: z.enum(["family", "student"]),
  personId: uuidSchema(),
  schoolId: uuidSchema(),
});

/** The names of whoever's card couldn't be drawn, in an answer whose body is the file. */
export const PAPERS_MISSING_HEADER = "x-zoonk-missing";

export type PaperToPrint = {
  card: ReportCardContent;
  id: string;
  language: string;
  place: string;
  school: { crest?: string; name: string };
};

/** `termKey` is the last term they say, or null for the whole year. */
async function toPapers(
  classes: readonly PaperFacts[],
  termKey: string | null,
): Promise<PaperToPrint[]> {
  const crest = await readCrest(classes[0]?.crestUrl ?? null);

  const papers = classes.flatMap((facts) =>
    facts.students.map((student) => ({
      card: toReportCard({ facts, student, termKey }),
      id: student.enrollmentId,
      language: facts.language,
      place: facts.place,
      school: { crest, name: facts.schoolName },
    })),
  );

  // A class of the school that closed nothing yet would add a sheet for each student with only their name.
  return papers.filter(
    ({ card }) => card.rows.length + card.skills.length + card.comments.length > 0,
  );
}

/** Each student's card, class after class, as the pile comes out of the printer. */
export async function readPapersToPrint({
  classIds,
  schoolId,
  termKey,
}: PapersToPrint): Promise<PaperToPrint[]> {
  const now = new Date();
  const classes: PaperFacts[] = [];

  for (const classId of classIds) {
    // oxlint-disable-next-line no-await-in-loop -- One class at a time, so a whole school never holds the pool.
    const read = await workInSchool(schoolId, async ({ db, school }) => {
      const { facts } = await readClassPapers({ classId, db, now, school });
      return facts;
    });

    if (read) {
      // oxlint-disable-next-line no-await-in-loop -- See above.
      classes.push({ ...read, subjects: await nameCourses(read.subjects) });
    }
  }

  return toPapers(classes, termKey);
}

/** A child's own, as it stands: the newest term shared, or the year where that's what a school gives. */
export async function readSharedPaperToPrint({
  schoolId,
  ...asked
}: z.output<typeof sharedPaperToPrintSchema>): Promise<PaperToPrint[]> {
  const shared = await workInSchool(schoolId, ({ db, school }) =>
    readSharedMarks({ ...asked, db, now: new Date(), school }),
  );

  if (!shared) {
    return [];
  }

  const { paper, terms } = shared;
  const facts = { ...paper, subjects: await nameCourses(paper.subjects) };
  return toPapers([facts], paper.template.every === "year" ? null : (terms[0]?.key ?? null));
}

/**
 * One file with every report card, for whoever may see each of these classes whole. Null for anyone else. It's
 * made while they wait and kept nowhere: a store of children's marks is one more thing to lose.
 */
export async function printPapers(
  asked: Omit<PapersToPrint, "schoolId">,
): Promise<Response | null> {
  const answers = await Promise.all(
    asked.classIds.map((classId) => askSchoolNow(seePapers, { classId })),
  );

  const schoolIds = new Set(
    answers.map((answer) => (answer.status === "ready" ? answer.data.schoolId : null)),
  );

  const [schoolId] = schoolIds;

  return schoolId && schoolIds.size === 1
    ? askApiForFile({ input: { ...asked, schoolId }, path: "school-papers", timeoutMs: LIMIT_MS })
    : null;
}

/**
 * One child's report card as a file, which a family is asked for when their child goes to another school. Null before
 * the school shared anything, and for whoever may not see it.
 */
export async function printSharedPaper({
  personId,
}: {
  personId: string;
}): Promise<Response | null> {
  const [answer, caller] = await Promise.all([
    askSchoolNow(seeSharedMarks, { personId }),
    getSchoolCaller(),
  ]);

  if (answer.status !== "ready" || !answer.data || !caller) {
    return null;
  }

  const input: z.input<typeof sharedPaperToPrintSchema> = {
    audience: caller.kind === "student" ? "student" : "family",
    personId,
    schoolId: answer.data.schoolId,
  };

  return askApiForFile({ input, path: "school-papers", timeoutMs: LIMIT_MS });
}
