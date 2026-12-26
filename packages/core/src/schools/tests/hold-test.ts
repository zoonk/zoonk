import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type Assignment, sql } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type ReadsOf, type SchoolsDb } from "../access/in-schools";
import {
  type AssignmentContent,
  type GivenQuestion,
  readAssignmentContent,
  testDraftSchema,
} from "../work/assignment-content";
import { readAssignment } from "../work/read-assignment";
import { toJson } from "../work/to-json";
import { readTestRules } from "./test-rules";

export type TestContent = AssignmentContent<"test">;

function readContent({ content, isGiven }: { content: unknown; isGiven: boolean }): TestContent {
  return isGiven
    ? readAssignmentContent({ content, kind: "test" })
    : testDraftSchema.parse(content);
}

/** What a test's own row says, read as a draft while nobody was given it. */
export function parseTest({
  content,
  givenById,
  rules,
}: Pick<Assignment, "content" | "givenById" | "rules">) {
  const isGiven = givenById !== null;
  return { content: readContent({ content, isGiven }), isGiven, rules: readTestRules(rules) };
}

export async function readTest(db: ReadsOf<"assignments">, assignmentId: string) {
  const row = await readAssignment(db, assignmentId);
  return row.kind === "test" ? { ...parseTest(row), row } : null;
}

export type ReadTest = NonNullable<Awaited<ReturnType<typeof readTest>>>;

/** One given on paper, which is all that has sheets to print and read. Null for any other. */
export async function readPaperTest(
  db: ReadsOf<"assignments">,
  assignmentId: string,
): Promise<ReadTest | null> {
  const test = await readTest(db, assignmentId);
  return test?.isGiven && test.rules.way === "paper" ? test : null;
}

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
