import "server-only";
import { db } from "@zoonk/db";
import { parseStoredLessonSpec } from "../lessons/_utils/stored-lesson-spec";
import { type TaughtProof } from "./school-unit-contract";

/** What the review a published lesson passed said about each piece of the curriculum it owes. */
export async function loadLessonProofs(lessonId: string): Promise<TaughtProof[]> {
  const lesson = await db.query.lessons.findFirst({
    columns: { spec: true },
    where: { contentStatus: "completed", id: lessonId, setAsideAt: { isNull: true } },
  });

  const curriculum = parseStoredLessonSpec(lesson?.spec)?.curriculum;

  return (curriculum?.verdicts ?? []).flatMap(({ isTaught, model, part }) => {
    const owed = curriculum?.parts[part];
    return owed ? [{ ...owed, isTaught, lessonId, model }] : [];
  });
}
