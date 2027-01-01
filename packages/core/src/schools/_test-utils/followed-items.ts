import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { listGradeItems } from "../library/shared-items";
import { classAt } from "./math-teacher";
import { type makeOneSchool } from "./one-school";
import { loadTestCurriculum } from "./test-curriculum";

const toIds = (items: readonly { id: string }[] = []) => items.map(({ id }) => id);

/** A curriculum nobody has written from, with this many items in grade 6 math, all about writing or none. */
export async function makeCurriculum({
  before = 0,
  isWriting = false,
  items = 12,
  place = null,
  textUse = "show",
}: {
  /** How many it has for grade 5. */
  before?: number;
  isWriting?: boolean;
  items?: number;
  place?: string | null;
  textUse?: "own-words" | "show";
} = {}) {
  const curriculum = randomUUID();

  await loadTestCurriculum({
    curriculum,
    isWriting,
    items: Array.from({ length: before + items }, (_, order) => ({
      code: null,
      grade: order < before ? "5" : "6",
      id: `${curriculum}.${order}`,
    })),
    place,
    textUse,
  });

  const [earlier, listed] = await Promise.all(
    ["5", "6"].map((gradeKey) => listGradeItems({ curriculum, gradeKey, subjectKey: "math" })),
  );

  return { beforeIds: toIds(earlier), curriculum, itemIds: toIds(listed) };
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
  }: { className?: string; curriculum: string; meets?: ReturnType<typeof classAt>[] },
): Promise<string> {
  const classSubjectId = school.subjectId(className, "math");

  await school.within((db) =>
    db
      .update(tables.classSubjects)
      .set({ grades: [{ curriculum, grade: "6" }], meets })
      .where(eq(tables.classSubjects.id, classSubjectId))
      .returning()
      .then(foundRow),
  );

  return classSubjectId;
}
