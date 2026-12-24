import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { askApiForFile } from "../../follow-ups/ask-api";
import { askSchoolNow } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { nameCourses } from "../classes/name-courses";
import { type PaperFacts } from "./paper-facts";
import { seePapers } from "./papers";
import { readClassPapers } from "./read-class-papers";
import { type ReportCardContent, toReportCard } from "./report-card";

const MOST_CLASSES = 60;
/** Four hundred cards take under half a minute, and a school's connection may be slow. */
const LIMIT_MS = 240_000;
const CREST_LIMIT_MS = 5000;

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

/** The names of whoever's card couldn't be drawn, in an answer whose body is the file. */
export const PAPERS_MISSING_HEADER = "x-zoonk-missing";

export type PaperToPrint = {
  card: ReportCardContent;
  id: string;
  language: string;
  place: string;
  school: { crest?: string; name: string };
};

/** Nothing is fetched while printing, so the crest goes in whole. A card without it still prints. */
async function readCrest(url: string | null): Promise<string | undefined> {
  if (!url) {
    return undefined;
  }

  const { data, error } = await safeAsync(async () => {
    const response = await fetch(url, { signal: AbortSignal.timeout(CREST_LIMIT_MS) });
    const type = response.headers.get("content-type") ?? "";
    const bytes = Buffer.from(await response.arrayBuffer());

    return response.ok && type.startsWith("image/")
      ? `data:${type};base64,${bytes.toString("base64")}`
      : undefined;
  });

  if (error) {
    logWarning("A school's report cards print without its crest", { error });
  }

  return data ?? undefined;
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
  return papers.filter(({ card }) => card.rows.length > 0 || card.comments.length > 0);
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
