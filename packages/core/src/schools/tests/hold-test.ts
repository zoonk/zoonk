import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { foundRow, sql } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type ReadsOf, type SchoolsDb } from "../access/in-schools";
import {
  type AssignmentContent,
  type GivenQuestion,
  readAssignmentContent,
  testDraftSchema,
} from "../work/assignment-content";
import { toJson } from "../work/to-json";
import { readTestRules } from "./test-rules";

export type TestContent = AssignmentContent<"test">;

function readContent({ content, isGiven }: { content: unknown; isGiven: boolean }): TestContent {
  return isGiven
    ? readAssignmentContent({ content, kind: "test" })
    : testDraftSchema.parse(content);
}

export async function readTest(db: ReadsOf<"assignments">, assignmentId: string) {
  const row = foundRow(
    await db.query.assignments.findFirst({
      where: { id: assignmentId },
      with: { classSubject: { with: { schoolClass: { with: { year: true } } } } },
    }),
  );

  const isGiven = row.givenById !== null;

  return row.kind === "test"
    ? {
        content: readContent({ content: row.content, isGiven }),
        isGiven,
        row,
        rules: readTestRules(row.rules),
      }
    : null;
}

export type ReadTest = NonNullable<Awaited<ReturnType<typeof readTest>>>;

/** A test held until the change is saved, so two people changing it take turns. */
export async function holdTest(db: SchoolsDb, assignmentId: string): Promise<ReadTest> {
  await db.execute(sql`SELECT id FROM assignments WHERE id = ${assignmentId}::uuid FOR UPDATE`);
  return (await readTest(db, assignmentId)) ?? refuse("notATest");
}

/** One nobody has been given yet. After that its questions never change, but for a key that was wrong. */
export async function holdDraftTest(db: SchoolsDb, assignmentId: string): Promise<ReadTest> {
  const test = await holdTest(db, assignmentId);
  return test.isGiven ? refuse("given") : test;
}

export function toDraftContent(questions: readonly GivenQuestion[]) {
  return toJson(testDraftSchema.parse({ questions, versions: {} }));
}

export function newQuestionId(): string {
  return randomUUIDv7();
}
