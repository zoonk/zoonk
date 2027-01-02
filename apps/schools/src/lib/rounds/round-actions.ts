"use server";

import { type ChangeAnswer, runChange } from "@/lib/run-change";
import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import { fixRoundKey, keepRoundKey } from "@zoonk/core/schools/rounds/correct-round";
import {
  type RoundChange,
  type RoundTestChange,
  changeRound,
  changeRoundTest,
  draftRound,
  dropRound,
} from "@zoonk/core/schools/rounds/draft-round";
import { giveRound, moveRound } from "@zoonk/core/schools/rounds/give-round";
import {
  addTestsToRound,
  swapRoundQuestion,
  takeBackIfFree,
} from "@zoonk/core/schools/rounds/make-round";
import { findTopicsForRound, readRoundBank } from "@zoonk/core/schools/rounds/round-bank";
import { type FoundTopic, type QuestionBank } from "@zoonk/core/schools/tests/question-bank";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MOST_TYPED = 200;
const MOST_ASKED = 100;

const addedSchema = z.strictObject({
  gradeKeys: z.array(z.string()).min(1),
  roundId: uuidSchema(),
  subjectKey: z.string(),
});

const swappedSchema = z.strictObject({ questionId: uuidSchema(), roundTestId: uuidSchema() });

const typedSchema = z.strictObject({
  roundTestId: uuidSchema(),
  typed: z.string().max(MOST_TYPED),
});

const bankSchema = z.strictObject({
  itemId: uuidSchema().optional(),
  most: z.int().min(1).max(MOST_ASKED).optional(),
  roundTestId: uuidSchema(),
  skillId: uuidSchema().optional(),
});

const INVALID = { message: "It isn't what the form sends.", status: "invalid" } as const;

export async function draftRoundAction(
  input: Unchecked<z.input<typeof draftRound.input>>,
): Promise<ChangeAnswer<{ roundId: string }>> {
  return runChange(draftRound, input);
}

export async function changeRoundAction(
  input: Unchecked<{ change: RoundChange; roundId: string }>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(changeRound, input);
}

export async function addRoundTestsAction(
  input: Unchecked<z.input<typeof addedSchema>>,
): Promise<SchoolAnswer<unknown>> {
  const { data } = addedSchema.safeParse(input);
  return data ? addTestsToRound(data) : INVALID;
}

export async function changeRoundTestAction(
  input: Unchecked<{ change: RoundTestChange; roundTestId: string }>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(changeRoundTest, input);
}

export async function swapRoundQuestionAction(
  input: Unchecked<z.input<typeof swappedSchema>>,
): Promise<SchoolAnswer<unknown>> {
  const { data } = swappedSchema.safeParse(input);
  return data ? swapRoundQuestion(data) : INVALID;
}

export async function findRoundTopicsAction(
  input: Unchecked<z.input<typeof typedSchema>>,
): Promise<SchoolAnswer<FoundTopic[]>> {
  const { data } = typedSchema.safeParse(input);
  return data ? findTopicsForRound(data) : INVALID;
}

export async function readRoundBankAction(
  input: Unchecked<z.input<typeof bankSchema>>,
): Promise<SchoolAnswer<QuestionBank>> {
  const { data } = bankSchema.safeParse(input);
  return data ? readRoundBank(data) : INVALID;
}

export async function dropRoundAction(roundId: Unchecked<string>): Promise<ChangeAnswer<unknown>> {
  return runChange(dropRound, { roundId });
}

export async function giveRoundAction(roundId: Unchecked<string>): Promise<ChangeAnswer<unknown>> {
  return runChange(giveRound, { roundId });
}

export async function moveRoundAction(
  input: Unchecked<z.input<typeof moveRound.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(moveRound, input);
}

export async function takeBackRoundAction(
  roundId: Unchecked<string>,
): Promise<SchoolAnswer<unknown>> {
  return isUuid(roundId) ? takeBackIfFree(roundId) : INVALID;
}

export async function keepRoundKeyAction(
  input: Unchecked<z.input<typeof keepRoundKey.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(keepRoundKey, input);
}

export async function fixRoundKeyAction(
  input: Unchecked<z.input<typeof fixRoundKey.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(fixRoundKey, input);
}
