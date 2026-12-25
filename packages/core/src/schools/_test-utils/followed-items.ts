import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { loadCurriculum } from "../curricula/load-curriculum";
import { listGradeItems } from "../library/shared-items";
import { classAt } from "./math-teacher";
import { type makeOneSchool } from "./one-school";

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

  await loadCurriculum({
    framework: {
      credit: null,
      id: curriculum,
      language: "en",
      license: null,
      name: "Test curriculum",
      place,
      publisher: curriculum,
      source: null,
      textUse,
      validFrom: null,
      validTo: null,
      version: "1",
    },
    items: Array.from({ length: items }, (_, order) => ({
      code: null,
      grades: ["6"],
      id: `${curriculum}.${order}`,
      isWriting,
      kind: "standard",
      order,
      otherCodes: [],
      parent: null,
      replacedBy: null,
      shortTitle: `Item ${order + 1}`,
      subjects: ["math"],
      teachable: true,
      text: `What item ${order + 1} asks`,
    })),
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
