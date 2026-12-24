"use server";

import { type ChangeAnswer, runChange } from "@/lib/run-change";
import { askSchoolNow } from "@zoonk/core/schools/access/run-school-capability";
import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import { type TestChange, changeTest, dropTest } from "@zoonk/core/schools/tests/draft-test";
import { fixKey } from "@zoonk/core/schools/tests/fix-key";
import { giveMoreTime, giveTest } from "@zoonk/core/schools/tests/give-test";
import {
  type TestBank,
  makeTestDraft,
  readTestBank,
  swapTestQuestion,
} from "@zoonk/core/schools/tests/make-test";
import { type OwnQuestion } from "@zoonk/core/schools/tests/own-question";
import { reportWrongKey } from "@zoonk/core/schools/tests/report-wrong-key";
import { rereadSheet } from "@zoonk/core/schools/tests/save-sheet";
import {
  type TestOnPaper,
  listTestsByNumber,
  seeTestPaper,
} from "@zoonk/core/schools/tests/see-paper";
import { type StudentSheet, seeStudentTest } from "@zoonk/core/schools/tests/see-student-test";
import { shareTest, takeBackTest } from "@zoonk/core/schools/tests/share-test";
import { swapSheets } from "@zoonk/core/schools/tests/swap-sheets";
import { writeQuestionForTest } from "@zoonk/core/schools/tests/write-question";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { after } from "next/server";
import { z } from "zod";

const madeSchema = z.strictObject({
  classSubjectId: uuidSchema(),
  isFirst: z.boolean(),
  title: z.string(),
});

const questionSchema = z.strictObject({ assignmentId: uuidSchema(), questionId: uuidSchema() });
const bankSchema = z.strictObject({ assignmentId: uuidSchema(), skillId: uuidSchema().optional() });
const skillSchema = z.strictObject({ assignmentId: uuidSchema(), skillId: uuidSchema() });

const INVALID = { message: "It isn't what the form sends.", status: "invalid" } as const;

export async function makeTestAction(
  input: Unchecked<z.input<typeof madeSchema>>,
): Promise<SchoolAnswer<{ assignmentId: string }>> {
  const { data } = madeSchema.safeParse(input);
  return data ? makeTestDraft(data) : INVALID;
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
): Promise<SchoolAnswer<TestBank>> {
  const { data } = bankSchema.safeParse(input);
  return data ? readTestBank(data) : INVALID;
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

export async function giveMoreTimeAction(
  input: Unchecked<z.input<typeof giveMoreTime.input>>,
): Promise<ChangeAnswer<{ works: number }>> {
  return runChange(giveMoreTime, input);
}

/** The test's own is right at once. Ours is told, so the next class never gets the same mistake. */
export async function fixKeyAction(
  input: Unchecked<z.input<typeof fixKey.input>>,
): Promise<ChangeAnswer<unknown>> {
  const answer = await runChange(fixKey, input);
  const { right = null } = fixKey.input.safeParse(input).data ?? {};

  if (answer.status === "ready" && answer.data.itemId) {
    const { itemId } = answer.data;
    after(() => reportWrongKey({ itemId, right }));
  }

  return answer;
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
