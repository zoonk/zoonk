import "server-only";
import { type TransactionClient, type Work } from "@zoonk/db";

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
  db: Pick<TransactionClient, "work">;
  now: Date;
  student: Student;
  /** Which version of the questions they get. */
  variant?: string;
}): Promise<string> {
  const ofStudent = { assignmentId, enrollmentId: student.id };
  const open = findOpenTry(await db.work.findMany({ where: ofStudent }));

  if (open.latest) {
    return open.latest.id;
  }

  await db.work.createMany({
    data: [
      {
        ...ofStudent,
        classId: student.classId,
        personId: student.personId,
        startedAt: now,
        try: open.next,
        variant,
      },
    ],
    skipDuplicates: true,
  });

  const { id } = await db.work.findUniqueOrThrow({
    select: { id: true },
    where: { assignmentEnrollmentTry: { ...ofStudent, try: open.next } },
  });

  return id;
}
