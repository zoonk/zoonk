import "server-only";
import { tables } from "@zoonk/db";
import { z } from "zod";
import { type SchoolReach } from "../access/reach";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { type TaughtSubject } from "./taught-subjects";

export const toCheckSchema = z.object({
  /** Null when more than one thing waits, so the class's own list opens. */
  assignmentId: z.string().nullable(),
  classId: z.string(),
  className: z.string(),
  /** One for each student's own piece of work. */
  count: z.int(),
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

  const { assignmentId: ofWork, classId: ofClass, enrollmentId } = tables.works;

  const works = await reach.works
    .select(
      { assignmentId: ofWork, classId: ofClass },
      {
        OR: [{ state: "handedIn" }, { answers: { verdict: "waiting" } }],
        assignment: { classSubjectId: { in: own.map(({ subject }) => subject.id) } },
        // Nobody reads for a student who left.
        enrollment: openOn({ now, schools }),
      },
    )
    .groupBy(ofWork, ofClass, enrollmentId);

  return [...Map.groupBy(works, ({ classId }) => classId)].map(([classId, waiting]) => {
    const assignmentIds = [...new Set(waiting.map(({ assignmentId }) => assignmentId))];

    return {
      assignmentId: assignmentIds.length === 1 ? (assignmentIds[0] ?? null) : null,
      classId,
      className: own.find(({ subject }) => subject.classId === classId)?.className ?? "",
      count: waiting.length,
    };
  });
}
