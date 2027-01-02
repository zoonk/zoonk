import { randomUUID } from "node:crypto";
import { type Assignment, foundRow, tables } from "@zoonk/db";
import { asSchool, type schoolClassFixture } from "../../../_test-utils/school-class";
import { type LessonStepAnswer } from "../../../lesson-player/contract";
import { loadGivenScreen } from "../../../lesson-player/given-lesson";
import { type SchoolsDb } from "../../access/in-schools";
import { answerLesson } from "../answer-given-lesson";
import { finishGivenLesson } from "../finish-lesson";
import { openClassLesson } from "../give-lesson";
import { loadGivenScreens, toLessonContent } from "../given-lesson";
import { loadToPlay } from "../load-to-play";
import { startGivenLesson, toGivenRun } from "../start-lesson";
import { toJson } from "../to-json";

type SchoolClass = Awaited<ReturnType<typeof schoolClassFixture>>;
type Given = { assignmentId: string; lessonId: string; version: number };

export const SCHOOL_ZONE = "America/Los_Angeles";
const YEAR_END = new Date("2027-06-12T00:00:00.000Z");

export async function loadGiven({ lessonId, version }: Pick<Given, "lessonId" | "version">) {
  const loaded = await loadToPlay({ lessonId, version });

  if (!loaded) {
    throw new Error("Expected the given lesson to play.");
  }

  return loaded;
}

type Asked = { lessonId: string; version?: number };

type ToAssign = { lesson: Awaited<ReturnType<typeof loadGiven>>["lesson"]; version: number };

async function assign(
  { schoolId }: SchoolClass,
  { lessonId, version = 1 }: Asked,
  make: (db: SchoolsDb, given: ToAssign) => Promise<Assignment>,
): Promise<Given> {
  const { lesson } = await loadGiven({ lessonId, version });
  const { id, lessonVersion } = await asSchool(schoolId, (db) => make(db, { lesson, version }));
  return { assignmentId: id, lessonId, version: lessonVersion ?? version };
}

/** A teacher gives the lesson as it is now. */
export function giveLesson(schoolClass: SchoolClass, asked: Asked): Promise<Given> {
  const { classId, classSubjectId } = schoolClass;

  return assign(schoolClass, asked, (db, { lesson, version }) =>
    db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: toJson(toLessonContent(lesson)),
        givenById: randomUUID(),
        kind: "lesson",
        lessonId: asked.lessonId,
        lessonVersion: version,
      })
      .returning()
      .then(foundRow),
  );
}

/** The class's next lesson, opened by whoever gets there first. */
export function openNext(schoolClass: SchoolClass, asked: Asked): Promise<Given> {
  const { classId, classSubjectId } = schoolClass;

  return assign(schoolClass, asked, (db, { lesson, version }) =>
    openClassLesson({ classId, classSubjectId, db, lesson, version, yearEnds: YEAR_END }),
  );
}

export async function startAs(
  schoolClass: SchoolClass,
  given: Given,
  { now = new Date(), student = 0 }: { now?: Date; student?: number } = {},
) {
  const enrollment = schoolClass.enrollments[student];

  if (!enrollment) {
    throw new Error("Expected the student to be in the class.");
  }

  const started = await asSchool(schoolClass.schoolId, (db) =>
    startGivenLesson({ assignmentId: given.assignmentId, db, now, student: enrollment }),
  );

  if (!started) {
    throw new Error("Expected the lesson to start.");
  }

  const loaded = await loadGiven(given);
  return { ...started, run: await toGivenRun({ ...loaded, ...started }) };
}

export async function answerAs(
  { schoolId }: SchoolClass,
  {
    answer,
    attemptId = randomUUID(),
    receivedAt = new Date(),
    retryRound,
    stepId,
    workId,
  }: {
    answer: LessonStepAnswer;
    attemptId?: string;
    receivedAt?: Date;
    retryRound?: number;
    stepId: string;
    workId: string;
  },
) {
  const screen = await loadGivenScreen(stepId);

  if (!screen) {
    throw new Error("Expected the screen to be there.");
  }

  return asSchool(schoolId, (db) =>
    answerLesson({
      db,
      input: { answer, attemptId, durationMs: 8000, retryRound },
      receivedAt,
      screen,
      timeZone: SCHOOL_ZONE,
      workId,
    }),
  );
}

export async function finishAs(
  { schoolId }: SchoolClass,
  given: Given,
  {
    now = new Date(),
    unplayableStepIds,
    workId,
  }: { now?: Date; unplayableStepIds?: string[]; workId: string },
) {
  const work = await asSchool(schoolId, (db) =>
    db.query.works.findFirst({ where: { id: workId } }).then(foundRow),
  );

  const screens = await loadGivenScreens({ ...given, since: work.startedAt });

  if (!screens) {
    throw new Error("Expected the given lesson to play.");
  }

  return asSchool(schoolId, (db) =>
    finishGivenLesson({
      db,
      given,
      now,
      screens,
      timeZone: SCHOOL_ZONE,
      unplayableStepIds,
      workId,
    }),
  );
}
