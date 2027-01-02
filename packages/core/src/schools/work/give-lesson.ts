import "server-only";
import { type Assignment, foundRow, sql, tables } from "@zoonk/db";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { type ReadsOf, type SchoolsDb } from "../access/in-schools";
import { getEndOfFinishing } from "../access/school-day";
import { toLessonContent } from "./given-lesson";
import { toJson } from "./to-json";

type GiveDb = ReadsOf<"assignments">;

/**
 * Keeps a version's screens from the nightly sweep for as long as a student may still finish them. It says
 * which lesson and until when, never for whom.
 */
export async function pinLesson({
  db,
  lessonId,
  version,
  yearEnds,
}: {
  db: Pick<SchoolsDb, "execute">;
  lessonId: string;
  version: number;
  /** The last day of the class's year. */
  yearEnds: Date;
}): Promise<void> {
  await db.execute(sql`
    INSERT INTO lesson_pins (lesson_id, version, until)
    VALUES (${lessonId}::uuid, ${version}, ${getEndOfFinishing(yearEnds)})
    ON CONFLICT (lesson_id, version) DO UPDATE
    SET until = GREATEST(lesson_pins.until, EXCLUDED.until), updated_at = now()`);
}

/**
 * The class's next lesson, which nobody gives: the first student to open it does, and fixes the version the
 * whole class plays. Thirty at once make one. The answer may name another version than the one asked for.
 */
export async function openClassLesson({
  classId,
  classSubjectId,
  db,
  lesson,
  version,
  yearEnds,
}: {
  classId: string;
  classSubjectId: string;
  db: GiveDb;
  lesson: PlayableLibraryLesson;
  version: number;
  yearEnds: Date;
}): Promise<Assignment> {
  await db
    .insert(tables.assignments)
    .values([
      {
        classId,
        classSubjectId,
        content: toJson(toLessonContent(lesson)),
        kind: "lesson",
        lessonId: lesson.id,
        lessonVersion: version,
      },
    ])
    .onConflictDoNothing();

  const assignment = foundRow(
    await db.query.assignments.findFirst({
      where: { classSubjectId, givenById: { isNull: true }, lessonId: lesson.id },
    }),
  );

  await pinLesson({
    db,
    lessonId: lesson.id,
    version: assignment.lessonVersion ?? version,
    yearEnds,
  });

  return assignment;
}
