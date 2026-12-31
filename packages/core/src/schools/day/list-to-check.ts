import "server-only";
import { tables } from "@zoonk/db";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type SchoolReach } from "../access/reach";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { assignmentKindSchema } from "../work/assignment-kind";
import { WORK_STATE_FIELDS, findWorkState } from "../work/given-rows";
import { type TaughtSubject } from "./taught-subjects";

export const toCheckSchema = z.object({
  /** Null when more than one thing waits, so the class's own list opens. */
  assignmentId: z.string().nullable(),
  classId: z.string(),
  className: z.string(),
  /** One for each student's own piece of work. */
  count: z.int(),
  /** The same count for each subject that has any. */
  subjects: z.array(z.object({ classSubjectId: z.string(), count: z.int() })),
  /** What it is, when only one thing waits. */
  work: z
    .object({
      kind: assignmentKindSchema,
      /** Whose title and picture a lesson goes by. */
      lessonId: z.string().nullable(),
      picture: lessonIconSchema,
      title: z.string(),
    })
    .nullable(),
});

/** What students handed in that only their teacher can read, one line for each class. */
export async function listToCheck({
  now,
  reach,
  schools,
  taught,
}: {
  now: Date;
  reach: SchoolReach;
  schools: readonly SchoolFacts[];
  taught: readonly TaughtSubject[];
}): Promise<z.output<typeof toCheckSchema>[]> {
  const own = taught.filter(({ mayCheck }) => mayCheck);

  if (own.length === 0) {
    return [];
  }

  const { assignmentId: ofWork, enrollmentId } = tables.works;

  const written = await reach.works
    .select(
      { assignmentId: ofWork, enrollmentId },
      {
        OR: [{ state: "handedIn" }, { answers: { verdict: "waiting" } }],
        assignment: { classSubjectId: { in: own.map(({ subject }) => subject.id) } },
        // Nobody reads for a student who left.
        enrollment: openOn({ now, schools }),
      },
    )
    .groupBy(ofWork, enrollmentId);

  // A test still going isn't theirs to read yet, and a later try can leave nothing to read in an earlier one.
  const tries =
    written.length === 0
      ? []
      : await reach.works.findMany({
          ...WORK_STATE_FIELDS,
          columns: { ...WORK_STATE_FIELDS.columns, assignmentId: true, classId: true },
          where: {
            assignmentId: { in: written.map((one) => one.assignmentId) },
            enrollmentId: { in: written.map((one) => one.enrollmentId) },
          },
          with: {
            assignment: {
              columns: {
                classSubjectId: true,
                dueAt: true,
                kind: true,
                lessonId: true,
                rules: true,
                title: true,
              },
            },
          },
        });

  const works = [
    ...Map.groupBy(tries, (one) => `${one.assignmentId}:${one.enrollmentId}`).values(),
  ].flatMap(([first, ...rest]) =>
    first && findWorkState({ asked: first.assignment, now, tries: [first, ...rest] }) === "toCheck"
      ? [first]
      : [],
  );

  return [...Map.groupBy(works, ({ classId }) => classId)].map(([classId, waiting]) => {
    const assignmentIds = [...new Set(waiting.map(({ assignmentId }) => assignmentId))];
    const only = assignmentIds.length === 1 ? waiting[0] : undefined;

    return {
      assignmentId: only?.assignmentId ?? null,
      classId,
      className: own.find(({ subject }) => subject.classId === classId)?.className ?? "",
      count: waiting.length,
      subjects: [...Map.groupBy(waiting, ({ assignment }) => assignment.classSubjectId)].map(
        ([classSubjectId, ofSubject]) => ({ classSubjectId, count: ofSubject.length }),
      ),
      work: only
        ? {
            kind: only.assignment.kind,
            lessonId: only.assignment.lessonId,
            picture: null,
            title: only.assignment.title ?? "",
          }
        : null,
    };
  });
}
