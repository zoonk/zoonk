import "server-only";
import { readStudentWriting } from "@zoonk/ai/tasks/schools/read-student-writing";
import { type Work, eq, foundRow, sql, tables } from "@zoonk/db";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { askForTeacher } from "../ai/ask-about-student";
import { listNamesAround, takeNamesOut } from "../ai/names-around";
import { oweWatch } from "../ai/watch-words";
import {
  type TakenWork,
  delaySchoolWork,
  finishSchoolWork,
  hasDueSchoolWork,
  oweSchoolWork,
  takeDueSchoolWork,
} from "../due/school-due";
import { yearRulesSchema } from "../places/year-schema";
import { readAssignmentContent } from "../work/assignment-content";
import { readWorkText } from "../work/hand-in-task";
import { toJson } from "../work/to-json";
import { findLatestTry } from "../work/work-decision";
import { isReadable, toStoredRead, toUnsureRead } from "./first-read";

const KIND = "readWriting";
const MOST_AT_ONCE = 60;
/** After this many tries the teacher reads it with nothing suggested, as if the tool were off. */
const MOST_TRIES = 3;

export function hasWritingToRead(now: Date): Promise<boolean> {
  return hasDueSchoolWork({ kind: KIND, now });
}

export function takeWritingToRead(now: Date): Promise<TakenWork[]> {
  return takeDueSchoolWork({ kind: KIND, limit: MOST_AT_ONCE, now });
}

/** In the change that hands it in. Whether it may be read is asked when it's about to be. */
export async function oweFirstRead({
  db,
  now,
  workId,
}: {
  db: SchoolsDb;
  now: Date;
  workId: string;
}): Promise<void> {
  await oweSchoolWork(db, { dueAt: now, kind: KIND, rowId: workId });
  // Handed in again while the last words were still being read.
  await delaySchoolWork(db, { dueAt: now, kind: KIND, rowId: workId });
  await oweWatch(db, { now, rowId: workId });
}

type ToRead = NonNullable<Awaited<ReturnType<typeof loadToRead>>>;

async function readAge(db: SchoolsDb, { enrollmentId }: Pick<Work, "enrollmentId">) {
  const { gradeKey, schoolClass } = foundRow(
    await db.query.enrollments.findFirst({
      where: { id: enrollmentId },
      with: { schoolClass: { with: { year: { columns: { rules: true } } } } },
    }),
  );

  const { stages } = yearRulesSchema.parse(schoolClass.year.rules);
  return stages.flatMap(({ grades }) => grades).find(({ key }) => key === gradeKey)?.age ?? null;
}

/** Null when there's nothing left to read: taken back, checked already, or with nothing to read it for. */
async function loadToRead(db: SchoolsDb, workId: string) {
  const work = await db.query.works.findFirst({ where: { id: workId } });

  if (work?.state !== "handedIn" || work.firstRead) {
    return null;
  }

  const { content, kind } = foundRow(
    await db.query.assignments.findFirst({ where: { id: work.assignmentId } }),
  );

  const age = await readAge(db, work);
  const text = readWorkText(work);

  if (kind !== "writing" || age === null || !text) {
    return null;
  }

  const given = readAssignmentContent({ content, kind });

  if (given.rubric.length === 0) {
    return null;
  }

  const { assignmentId, enrollmentId } = work;

  const earlier = await db.query.works.findMany({
    where: { assignmentId, enrollmentId, sentAt: { isNotNull: true }, try: { lt: work.try } },
  });

  const before = findLatestTry(earlier);

  return {
    age,
    before: before?.reply ? { teacherSaid: before.reply, text: readWorkText(before) } : null,
    given,
    names: await listNamesAround(db, enrollmentId),
    text,
    work,
  };
}

async function read({ age, before, given, names, text }: ToRead) {
  if (!isReadable(text)) {
    return toUnsureRead(null);
  }

  const { language, prompt, rubric } = given;

  const { putBack, texts } = takeNamesOut({
    names,
    of: "text",
    texts: [text, prompt, before?.text ?? "", before?.teacherSaid ?? ""],
  });

  const [ownWords = "", task = "", earlier = "", teacherSaid = ""] = texts;

  const { data, provenance } = await readStudentWriting({
    age,
    analytics: { contentScope: "personal" },
    before: before && { teacherSaid, text: earlier },
    language,
    rubric: rubric.map(({ criterion, description, id }) => ({ criterion, description, id })),
    task,
    text: ownWords,
  });

  const model = provenance?.model ?? null;
  const said = putBack(data);
  return said ? toStoredRead({ model, read: said, rubric, text }) : toUnsureRead(model);
}

/**
 * One text's first read, from the row that owes it. It's saved only on the words it was about: one taken back,
 * changed and handed in again meanwhile still owes its own. Nothing of it reaches the student: only what their teacher sends does.
 */
export async function readOwedWriting({
  rowId,
  schoolId,
  tries,
}: Pick<TakenWork, "rowId" | "schoolId" | "tries">): Promise<void> {
  const toRead = await workInSchool(schoolId, ({ db }) => loadToRead(db, rowId));

  const finish = () =>
    workInSchool(schoolId, ({ db }) => finishSchoolWork(db, { kind: KIND, rowId }));

  if (!toRead || tries > MOST_TRIES) {
    await finish();
    return;
  }

  const { work } = toRead;

  const { data: firstRead, error } = await safeAsync(() =>
    askForTeacher({
      ask: () => read(toRead),
      enrollmentId: work.enrollmentId,
      schoolId,
      startedAt: work.startedAt,
      tool: "writing",
    }),
  );

  if (error) {
    // The run tries again and keeps what's thrown, so it carries nothing the student wrote.
    throw withoutPayload(error);
  }

  await workInSchool(schoolId, async ({ db }) => {
    await db.execute(sql`SELECT id FROM works WHERE id = ${rowId}::uuid FOR UPDATE`);
    const now = await db.query.works.findFirst({ where: { id: rowId } });
    const isSame = now?.finishedAt?.getTime() === work.finishedAt?.getTime();

    if (now?.state === "handedIn" && !isSame) {
      return;
    }

    // One nobody could look at for danger was left to the teacher meanwhile, and stays theirs.
    if (firstRead && isSame && !now?.firstRead) {
      foundRow(
        await db
          .update(tables.works)
          .set({ firstRead: toJson(firstRead) })
          .where(eq(tables.works.id, rowId))
          .returning({ id: tables.works.id }),
      );
    }

    await finishSchoolWork(db, { kind: KIND, rowId });
  });
}
