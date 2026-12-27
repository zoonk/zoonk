import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type SchoolReach } from "../access/reach";
import { readTestRules } from "./test-rules";

const SHOWN_DAYS = 3;
/** Somebody above the teacher has to decide, which takes longer than reading that it's done. */
const WAITING_DAYS = 14;

/** Tests whose question we or an office corrected lately, or found wrong in a closed term, so whoever gave one hears of it. */
export async function listFixedTests({
  classSubjectIds,
  now,
  reach,
}: {
  classSubjectIds: readonly string[];
  now: Date;
  reach: SchoolReach;
}): Promise<{ assignmentId: string; className: string; isWaiting: boolean; title: string }[]> {
  if (classSubjectIds.length === 0) {
    return [];
  }

  const daysAgo = (days: number) => new Date(now.getTime() - days * MS_PER_DAY);

  const tests = await reach.assignments.findMany({
    columns: { id: true, rules: true, title: true },
    orderBy: { updatedAt: "desc" },
    where: {
      classSubjectId: { in: [...classSubjectIds] },
      givenById: { isNotNull: true },
      kind: "test",
      updatedAt: { gte: daysAgo(WAITING_DAYS) },
    },
    with: { classSubject: { columns: {}, with: { schoolClass: { columns: { name: true } } } } },
  });

  return tests.flatMap(({ classSubject, id, rules, title }) => {
    const { fixed, found } = readTestRules(rules);

    const isFixed = fixed.some(
      ({ at, by }) => by !== "teacher" && new Date(at) >= daysAgo(SHOWN_DAYS),
    );

    const isWaiting = found.some(({ at }) => new Date(at) >= daysAgo(WAITING_DAYS));

    return isFixed || isWaiting
      ? [
          {
            assignmentId: id,
            className: classSubject.schoolClass.name,
            /** In a closed term, where it waits for somebody to decide. */
            isWaiting,
            title: title ?? "",
          },
        ]
      : [];
  });
}
