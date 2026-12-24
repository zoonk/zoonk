import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type SchoolReach } from "../access/reach";
import { readTestRules } from "./test-rules";

const SHOWN_DAYS = 3;

/** Tests whose question we corrected lately, so whoever gave one hears that its scores changed. */
export async function listFixedTests({
  classSubjectIds,
  now,
  reach,
}: {
  classSubjectIds: readonly string[];
  now: Date;
  reach: SchoolReach;
}): Promise<{ assignmentId: string; className: string; title: string }[]> {
  if (classSubjectIds.length === 0) {
    return [];
  }

  const since = new Date(now.getTime() - SHOWN_DAYS * MS_PER_DAY);

  const tests = await reach.assignment.findMany({
    orderBy: { updatedAt: "desc" },
    select: {
      classSubject: { select: { schoolClass: { select: { name: true } } } },
      id: true,
      rules: true,
      title: true,
    },
    where: {
      classSubjectId: { in: [...classSubjectIds] },
      givenById: { not: null },
      kind: "test",
      updatedAt: { gte: since },
    },
  });

  return tests
    .filter(({ rules }) =>
      readTestRules(rules).fixed.some(({ at, by }) => by === "zoonk" && new Date(at) >= since),
    )
    .map(({ classSubject, id, title }) => ({
      assignmentId: id,
      className: classSubject.schoolClass.name,
      title: title ?? "",
    }));
}
