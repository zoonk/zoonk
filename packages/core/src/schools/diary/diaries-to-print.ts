import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { askApiForFile } from "../../follow-ups/ask-api";
import { askSchoolNow } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { nameCourses } from "../classes/name-courses";
import { readCrest } from "../schools/read-crest";
import { CLASSES_A_FILE } from "./classes-a-file";
import { type DiaryFacts } from "./diary-schema";
import { readDiary } from "./read-diary";
import { seeDiaryToPrint } from "./see-diary";
import { type DiaryContent, toDiary } from "./to-diary";

/** Eight classes take about half a minute, and a school's connection may be slow. */
const LIMIT_MS = 240_000;

/** What crosses to the API: ids, never a child's day. It reads the records again. */
export const diariesToPrintSchema = z.strictObject({
  classIds: z.array(uuidSchema()).min(1).max(CLASSES_A_FILE),
  schoolId: uuidSchema(),
  /** With 2, each diary starts on a sheet of its own. */
  sides: z.union([z.literal(1), z.literal(2)]),
  /** Every term so far when it's null. */
  termKey: z.string().nullable(),
});

export type DiariesToPrint = z.output<typeof diariesToPrintSchema>;

export type DiaryToPrint = {
  content: DiaryContent;
  id: string;
  language: string;
  place: string;
  school: { crest?: string; name: string };
};

/** Every diary of each class, class after class. */
export async function readDiariesToPrint({
  classIds,
  schoolId,
  termKey,
}: DiariesToPrint): Promise<DiaryToPrint[]> {
  const now = new Date();
  const classes: DiaryFacts[] = [];

  for (const classId of classIds) {
    // oxlint-disable-next-line no-await-in-loop -- One class at a time, so a whole school never holds the pool.
    const read = await workInSchool(schoolId, ({ db, school }) =>
      readDiary({ classId, classSubjectIds: null, db, now, onlySubjectId: null, school, termKey }),
    );

    if (read) {
      // oxlint-disable-next-line no-await-in-loop -- See above.
      classes.push({ ...read, subjects: await nameCourses(read.subjects) });
    }
  }

  const crest = await readCrest(classes[0]?.crestUrl ?? null);

  return classes.flatMap((facts) =>
    facts.documents.map((document) => ({
      content: toDiary({ document, facts }),
      id: document.id,
      language: facts.language,
      place: facts.place,
      school: { crest, name: facts.schoolName },
    })),
  );
}

/**
 * One file with every diary of these classes, for whoever may print each of them whole. Null for anyone else.
 * It's made while they wait and kept nowhere.
 */
export async function printDiaries(
  asked: Omit<DiariesToPrint, "schoolId">,
): Promise<Response | null> {
  const answers = await Promise.all(
    asked.classIds.map((classId) => askSchoolNow(seeDiaryToPrint, { classId })),
  );

  const schoolIds = new Set(
    answers.map((answer) =>
      answer.status === "ready" && answer.data.mayPrint ? answer.data.schoolId : null,
    ),
  );

  const [schoolId] = schoolIds;

  return schoolId && schoolIds.size === 1
    ? askApiForFile({ input: { ...asked, schoolId }, path: "school-diaries", timeoutMs: LIMIT_MS })
    : null;
}
