"use server";

import { type ChangeAnswer, runChange } from "@/lib/run-change";
import { askSchoolNow } from "@zoonk/core/schools/access/run-school-capability";
import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import { countLateTest } from "@zoonk/core/schools/tests/count-late";
import { changeTest, dropTest } from "@zoonk/core/schools/tests/draft-test";
import { endTest } from "@zoonk/core/schools/tests/end-test";
import { draftFirstTest } from "@zoonk/core/schools/tests/first-test-for";
import { fixKey } from "@zoonk/core/schools/tests/fix-key";
import { changeTestDay, giveMoreTime, giveTest } from "@zoonk/core/schools/tests/give-test";
import { keepTestOpen } from "@zoonk/core/schools/tests/keep-open";
import {
  addToClassTest,
  copyOwnTest,
  makeTestDraft,
  readTestBank,
  swapTestQuestion,
} from "@zoonk/core/schools/tests/make-test";
import { type OwnQuestion } from "@zoonk/core/schools/tests/own-question";
import {
  type FoundTopic,
  type QuestionBank,
  findTopicsForTest,
  readItemQuestions,
} from "@zoonk/core/schools/tests/question-bank";
import { rereadSheet } from "@zoonk/core/schools/tests/save-sheet";
import { type TestOnPaper, seeTestPaper } from "@zoonk/core/schools/tests/see-paper";
import { listTestsByNumber } from "@zoonk/core/schools/tests/see-pile";
import { type StudentSheet, seeStudentTest } from "@zoonk/core/schools/tests/see-student-test";
import { shareTest, takeBackTest } from "@zoonk/core/schools/tests/share-test";
import { swapSheets } from "@zoonk/core/schools/tests/swap-sheets";
import { tellOffice } from "@zoonk/core/schools/tests/tell-office";
import { type TestChange } from "@zoonk/core/schools/tests/test-change";
import { writeQuestionForTest } from "@zoonk/core/schools/tests/write-question";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MOST_TYPED = 200;

const madeSchema = z.strictObject({
  classSubjectId: uuidSchema(),
  examKey: z.string().optional(),
  isFirst: z.boolean(),
  startsEmpty: z.boolean().optional(),
  title: z.string(),
});

const copiedSchema = z.strictObject({ assignmentId: uuidSchema(), classSubjectId: uuidSchema() });
const questionSchema = z.strictObject({ assignmentId: uuidSchema(), questionId: uuidSchema() });

const askedSchema = z.strictObject({
  most: z.int().positive().optional(),
  skillId: uuidSchema().optional(),
});

const bankSchema = askedSchema.extend({
  assignmentId: uuidSchema(),
  itemId: uuidSchema().optional(),
});

const itemBankSchema = askedSchema.extend({
  age: z.int().nullable(),
  itemId: uuidSchema(),
  schoolId: uuidSchema(),
});

const topicSchema = z.strictObject({
  assignmentId: uuidSchema(),
  typed: z.string().max(MOST_TYPED),
});

const addedSchema = z.strictObject({
  classSubjectId: uuidSchema(),
  itemId: uuidSchema(),
  title: z.string(),
});

const skillSchema = z.strictObject({ assignmentId: uuidSchema(), skillId: uuidSchema() });

const INVALID = { message: "It isn't what the form sends.", status: "invalid" } as const;

export async function makeTestAction(
  input: Unchecked<z.input<typeof madeSchema>>,
): Promise<SchoolAnswer<{ assignmentId: string }>> {
  const { data } = madeSchema.safeParse(input);
  return data ? makeTestDraft(data) : INVALID;
}

/** One of theirs, as a draft for another class. */
export async function copyTestAction(
  input: Unchecked<z.input<typeof copiedSchema>>,
): Promise<SchoolAnswer<{ assignmentId: string }>> {
  const { data } = copiedSchema.safeParse(input);
  return data ? copyOwnTest(data) : INVALID;
}

export async function draftFirstTestAction(
  input: Unchecked<z.input<typeof draftFirstTest.input>>,
): Promise<ChangeAnswer<{ assignmentId: string }>> {
  return runChange(draftFirstTest, input);
}

export async function changeTestAction(
  input: Unchecked<{ assignmentId: string; change: TestChange }>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(changeTest, input);
}

export async function swapQuestionAction(
  input: Unchecked<z.input<typeof questionSchema>>,
): Promise<SchoolAnswer<unknown>> {
  const { data } = questionSchema.safeParse(input);
  return data ? swapTestQuestion(data) : INVALID;
}

export async function readBankAction(
  input: Unchecked<z.input<typeof bankSchema>>,
): Promise<SchoolAnswer<QuestionBank>> {
  const { data } = bankSchema.safeParse(input);
  return data ? readTestBank(data) : INVALID;
}

/** The official codes a teacher typed while building a test, those with something to ask. */
export async function findTopicsAction(
  input: Unchecked<z.input<typeof topicSchema>>,
): Promise<SchoolAnswer<FoundTopic[]>> {
  const { data } = topicSchema.safeParse(input);
  return data ? findTopicsForTest(data) : INVALID;
}

export async function readItemBankAction(
  input: Unchecked<z.input<typeof itemBankSchema>>,
): Promise<SchoolAnswer<QuestionBank>> {
  const { data } = itemBankSchema.safeParse(input);
  return data ? readItemQuestions(data) : INVALID;
}

export async function addToClassTestAction(
  input: Unchecked<z.input<typeof addedSchema>>,
): Promise<SchoolAnswer<unknown>> {
  const { data } = addedSchema.safeParse(input);
  return data ? addToClassTest(data) : INVALID;
}

export async function writeQuestionAction(
  input: Unchecked<z.input<typeof skillSchema>>,
): Promise<SchoolAnswer<Extract<OwnQuestion, { kind: "choice" }>>> {
  const { data } = skillSchema.safeParse(input);
  return data ? writeQuestionForTest(data) : INVALID;
}

export async function dropTestAction(
  assignmentId: Unchecked<string>,
): Promise<ChangeAnswer<{ classId: string }>> {
  return runChange(dropTest, { assignmentId });
}

export async function giveTestAction(
  input: Unchecked<z.input<typeof giveTest.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(giveTest, input);
}

export async function changeTestDayAction(
  input: Unchecked<z.input<typeof changeTestDay.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(changeTestDay, input);
}

export async function keepTestOpenAction(
  input: Unchecked<z.input<typeof keepTestOpen.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(keepTestOpen, input);
}

export async function giveMoreTimeAction(
  input: Unchecked<z.input<typeof giveMoreTime.input>>,
): Promise<ChangeAnswer<{ works: number }>> {
  return runChange(giveMoreTime, input);
}

export async function endTestAction(
  input: Unchecked<z.input<typeof endTest.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(endTest, input);
}

export async function countLateTestAction(
  input: Unchecked<z.input<typeof countLateTest.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(countLateTest, input);
}

export async function fixKeyAction(
  input: Unchecked<z.input<typeof fixKey.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(fixKey, input);
}

export async function tellOfficeAction(
  input: Unchecked<z.input<typeof tellOffice.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(tellOffice, input);
}

export async function rereadSheetAction(
  input: Unchecked<z.input<typeof rereadSheet.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(rereadSheet, input);
}

export async function swapSheetsAction(
  input: Unchecked<z.input<typeof swapSheets.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(swapSheets, input);
}

export async function readStudentTestAction(
  input: Unchecked<z.input<typeof seeStudentTest.input>>,
): Promise<StudentSheet | null> {
  const { data } = seeStudentTest.input.safeParse(input);
  const answer = data && (await askSchoolNow(seeStudentTest, data));
  return answer?.status === "ready" ? answer.data : null;
}

type OtherTest = { className: string; title: string };

/** Which test a sheet that got into the pile is from. */
export async function findTestAction(
  input: Unchecked<z.input<typeof listTestsByNumber.input>>,
): Promise<OtherTest | null> {
  const { data } = listTestsByNumber.input.safeParse(input);
  const answer = data && (await askSchoolNow(listTestsByNumber, data));
  return answer?.status === "ready" ? answer.data.found : null;
}

/** Everything a set of tests prints. */
export async function readTestPaperAction(
  assignmentId: Unchecked<string>,
): Promise<TestOnPaper | null> {
  if (!isUuid(assignmentId)) {
    return null;
  }

  const answer = await askSchoolNow(seeTestPaper, { assignmentId });
  return answer.status === "ready" ? answer.data : null;
}

export async function shareTestAction(
  input: Unchecked<z.input<typeof shareTest.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(shareTest, input);
}

export async function takeBackTestAction(
  input: Unchecked<z.input<typeof takeBackTest.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(takeBackTest, input);
}
