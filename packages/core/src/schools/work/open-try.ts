import "server-only";
import { type Filter, type Work, foundRow, tables } from "@zoonk/db";
import { type ReadsOf } from "../access/in-schools";

type Student = { classId: string; id: string; personId: string };

/** The try a student goes on with. One that's done is done: opening it again starts another. */
export function findOpenTry<Try extends Pick<Work, "state" | "try">>(
  works: readonly Try[],
): { latest: Try | null; next: number } {
  const latest = works.toSorted((a, b) => b.try - a.try)[0] ?? null;

  return latest?.state === "started"
    ? { latest, next: latest.try }
    : { latest: null, next: (latest?.try ?? 0) + 1 };
}

/** Goes on with the open try, or starts the next. Two tabs opening it at once share one. */
export async function openTry({
  assignmentId,
  db,
  now,
  student,
  variant,
}: {
  assignmentId: string;
  db: ReadsOf<"works">;
  now: Date;
  student: Student;
  /** Which version of the questions they get. */
  variant?: string;
}): Promise<string> {
  const ofStudent = { assignmentId, enrollmentId: student.id } satisfies Filter<"works">;
  const open = findOpenTry(await db.query.works.findMany({ where: ofStudent }));

  if (open.latest) {
    return open.latest.id;
  }

  await db
    .insert(tables.works)
    .values([
      {
        ...ofStudent,
        classId: student.classId,
        personId: student.personId,
        startedAt: now,
        try: open.next,
        variant,
      },
    ])
    .onConflictDoNothing();

  const { id } = foundRow(
    await db.query.works.findFirst({
      columns: { id: true },
      where: { ...ofStudent, try: open.next },
    }),
  );

  return id;
}
