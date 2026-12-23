import "server-only";
import { type Assignment, type TransactionClient } from "@zoonk/db";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { toLessonContent } from "./given-lesson";
import { toJson } from "./to-json";

type GiveDb = Pick<TransactionClient, "$executeRaw" | "assignment">;

/** Keeps a version's screens from the nightly sweep. It says which lesson and until when, never for whom. */
export async function pinLesson({
  db,
  lessonId,
  until,
  version,
}: {
  db: Pick<TransactionClient, "$executeRaw">;
  lessonId: string;
  until: Date;
  version: number;
}): Promise<void> {
  await db.$executeRaw`
    INSERT INTO lesson_pins (lesson_id, version, until)
    VALUES (${lessonId}::uuid, ${version}, ${until})
    ON CONFLICT (lesson_id, version) DO UPDATE
    SET until = GREATEST(lesson_pins.until, EXCLUDED.until), updated_at = now()`;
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
  until,
  version,
}: {
  classId: string;
  classSubjectId: string;
  db: GiveDb;
  lesson: PlayableLibraryLesson;
  /** When the class's year ends. */
  until: Date;
  version: number;
}): Promise<Assignment> {
  await db.assignment.createMany({
    data: [
      {
        classId,
        classSubjectId,
        content: toJson(toLessonContent(lesson)),
        kind: "lesson",
        lessonId: lesson.id,
        lessonVersion: version,
      },
    ],
    skipDuplicates: true,
  });

  const assignment = await db.assignment.findFirstOrThrow({
    where: { classSubjectId, givenById: null, lessonId: lesson.id },
  });

  await pinLesson({ db, lessonId: lesson.id, until, version: assignment.lessonVersion ?? version });
  return assignment;
}
