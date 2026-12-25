import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { listGradeItems } from "../library/shared-items";
import { classAt } from "./math-teacher";
import { type makeOneSchool } from "./one-school";
import { loadTestCurriculum } from "./test-curriculum";

/** A curriculum nobody has written from, with this many items in grade 6 math, all about writing or none. */
export async function makeCurriculum({
  isWriting = false,
  items = 12,
  place = null,
  textUse = "show",
}: {
  isWriting?: boolean;
  items?: number;
  place?: string | null;
  textUse?: "own-words" | "show";
} = {}) {
  const curriculum = randomUUID();

  await loadTestCurriculum({
    curriculum,
    isWriting,
    items: Array.from({ length: items }, (_, order) => ({
      code: null,
      id: `${curriculum}.${order}`,
    })),
    place,
    textUse,
  });

  const listed = await listGradeItems({ curriculum, gradeKey: "6", subjectKey: "math" });
  return { curriculum, itemIds: listed.map(({ id }) => id) };
}

type School = Awaited<ReturnType<typeof makeOneSchool>>;

const FRIDAY = 5;

/** Math of this class follows a curriculum, three mornings a week. */
export async function followCurriculum(
  school: School,
  {
    className = "6A",
    curriculum,
    meets = [classAt(1), classAt(3), classAt(FRIDAY)],
    wantsCourse = false,
  }: {
    className?: string;
    curriculum: string;
    meets?: ReturnType<typeof classAt>[];
    wantsCourse?: boolean;
  },
): Promise<string> {
  const classSubjectId = school.subjectId(className, "math");

  await school.within((db) =>
    db
      .update(tables.classSubjects)
      .set({ grades: [{ curriculum, grade: "6", ...(wantsCourse && { wantsCourse }) }], meets })
      .where(eq(tables.classSubjects.id, classSubjectId))
      .returning()
      .then(foundRow),
  );

  return classSubjectId;
}
