import { type TransactionClient } from "@zoonk/db";
import { readStagedLessonVersion } from "../../../library/lessons/lesson-versions";
import { type StoredChange } from "../contract";
import { PRIVATE_CONTENT } from "./resolved-change";

/** What a lesson's writer reads when it starts, so an unwritten lesson can still fix it. */
const OUTLINE_FIELDS: ReadonlySet<string> = new Set(["title", "description", "canDo"]);

/** Changes only a lesson's outline row: its title, description or can-do line. */
export function changesLessonOutline(changes: readonly StoredChange[]): boolean {
  return changes.every(
    (change) =>
      change.model === "Lesson" &&
      change.op === "set" &&
      change.fields.every(({ field }) => OUTLINE_FIELDS.has(field)),
  );
}

export async function lessonProblem(
  db: TransactionClient,
  { lessonId, outline = false }: { lessonId: string; outline?: boolean },
): Promise<string | null> {
  const lesson = await db.lesson.findUnique({
    select: { contentStatus: true, ownerId: true, visibility: true },
    where: { id: lessonId },
  });

  if (!lesson) {
    return `No Lesson with id ${lessonId}.`;
  }

  if (lesson.visibility === "private" || lesson.ownerId) {
    return PRIVATE_CONTENT;
  }

  if (lesson.contentStatus === "running") {
    return "This lesson is being written right now; fix it once it's published.";
  }

  if (lesson.contentStatus !== "completed" && !outline) {
    return "This lesson isn't written yet: until it's published, a fix may set only its title, description and canDo.";
  }

  return (await readStagedLessonVersion(lessonId, db))
    ? "A new version of this lesson is waiting to replace it; fix it once that version is published."
    : null;
}
