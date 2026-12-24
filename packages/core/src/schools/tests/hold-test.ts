import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import {
  type AssignmentContent,
  FIRST_VERSION,
  type GivenQuestion,
  assignmentContentSchemas,
  readAssignmentContent,
} from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { toJson } from "../work/to-json";
import { readTestRules } from "./test-rules";

export type TestContent = AssignmentContent<"test">;

export async function readTest(db: Pick<SchoolsDb, "assignment">, assignmentId: string) {
  const row = await db.assignment.findUniqueOrThrow({
    include: { classSubject: { include: { schoolClass: { include: { year: true } } } } },
    where: { id: assignmentId },
  });

  return row.kind === "test"
    ? {
        content: readAssignmentContent({ content: row.content, kind: "test" }),
        isGiven: row.givenById !== null,
        row,
        rules: readTestRules(row.rules),
      }
    : null;
}

export type ReadTest = NonNullable<Awaited<ReturnType<typeof readTest>>>;

/** A test held until the change is saved, so two people changing it take turns. */
export async function holdTest(db: SchoolsDb, assignmentId: string): Promise<ReadTest> {
  await db.$queryRaw`SELECT id FROM assignments WHERE id = ${assignmentId}::uuid FOR UPDATE`;
  return (await readTest(db, assignmentId)) ?? refuse("notATest");
}

/** One nobody has been given yet. After that its questions never change, but for a key that was wrong. */
export async function holdDraftTest(db: SchoolsDb, assignmentId: string): Promise<ReadTest> {
  const test = await holdTest(db, assignmentId);
  return test.isGiven ? refuse("given") : test;
}

/** A test as its teacher is making it: its questions in order, in the one version there is so far. */
export function toDraftContent({
  assignmentId,
  questions,
}: {
  assignmentId: string;
  questions: readonly GivenQuestion[];
}) {
  return toJson(
    assignmentContentSchemas.test.parse({
      questions,
      versions: {
        [FIRST_VERSION]: makeVersion({ assignmentId, letter: FIRST_VERSION, questions }),
      },
    }),
  );
}

export function newQuestionId(): string {
  return randomUUIDv7();
}
