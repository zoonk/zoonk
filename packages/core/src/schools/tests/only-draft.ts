import "server-only";
import { sql } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { readTestRules } from "./test-rules";

export const MAKING_ONE = "makingOne";

/** Two people, or two presses, that start a test for a class's subject at once start one. */
export async function refuseSecondDraft(db: SchoolsDb, classSubjectId: string): Promise<void> {
  await db.execute(
    sql`SELECT id FROM class_subjects WHERE id = ${classSubjectId}::uuid FOR UPDATE`,
  );

  const drafts = await db.query.assignments.findMany({
    columns: { rules: true },
    where: {
      classSubjectId,
      givenById: { isNull: true },
      kind: "test",
      roundTestId: { isNull: true },
    },
  });

  if (drafts.some(({ rules }) => !readTestRules(rules).isFirst)) {
    refuse(MAKING_ONE);
  }
}
