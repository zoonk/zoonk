import { type TestRound } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type ReadRoundTest } from "./round-rules";

/** A class's subject, with what its grade is asked there. */
export type RoundPlace = { classId: string; classSubjectId: string; test: ReadRoundTest };

/** Every class that has a grade of it in its subject, in a year that's open on one of its days. */
export async function listPlaces(
  db: SchoolsDb,
  { round: { firstDay, lastDay }, tests }: { round: TestRound; tests: readonly ReadRoundTest[] },
): Promise<RoundPlace[]> {
  if (!firstDay || !lastDay) {
    return [];
  }

  const subjects = await db.query.classSubjects.findMany({
    orderBy: { id: "asc" },
    where: {
      schoolClass: {
        year: { endsOn: { gte: firstDay }, startsOn: { lte: lastDay }, state: "open" },
      },
      subjectKey: { in: tests.map(({ subjectKey }) => subjectKey) },
    },
    with: { schoolClass: { columns: { gradeKeys: true } } },
  });

  return subjects.flatMap(({ classId, id, schoolClass, subjectKey }) =>
    tests
      .filter(
        (test) => test.subjectKey === subjectKey && schoolClass.gradeKeys.includes(test.gradeKey),
      )
      .map((test) => ({ classId, classSubjectId: id, test })),
  );
}
