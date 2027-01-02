"use server";

import { type ChangeAnswer, runChange } from "@/lib/run-change";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { heardInPerson } from "@zoonk/core/schools/reading/heard-in-person";
import { changeDueDay } from "@zoonk/core/schools/work/change-due-day";
import { checkAnswer, checkWork } from "@zoonk/core/schools/work/check-work";
import { giveWork } from "@zoonk/core/schools/work/give-work";
import { handInFor } from "@zoonk/core/schools/work/hand-in-for";
import { letGoAhead } from "@zoonk/core/schools/work/let-go-ahead";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { type z } from "zod";

/** What was given, so it can be taken back, or why it wasn't. */
export async function giveWorkAction(
  key: Unchecked<string>,
  input: Unchecked<z.input<typeof giveWork.input>>,
): Promise<
  { assignmentId: string; status: "ready" } | { reason: string | null; status: "failed" }
> {
  const sent = giveWork.input.safeParse(input);

  if (!sent.success || !isUuid(key)) {
    return { reason: null, status: "failed" };
  }

  const answer = await changeSchool(giveWork, sent.data, { key });

  return answer.status === "ready"
    ? { assignmentId: answer.data.assignmentId, status: "ready" }
    : { reason: answer.status === "refused" ? answer.reason : null, status: "failed" };
}

export async function changeDueDayAction(
  input: Unchecked<z.input<typeof changeDueDay.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(changeDueDay, input);
}

export async function checkAnswerAction(
  input: Unchecked<z.input<typeof checkAnswer.input>>,
): Promise<ChangeAnswer<unknown>> {
  return runChange(checkAnswer, input);
}

export async function checkWorkAction(
  input: Unchecked<z.input<typeof checkWork.input>>,
): Promise<boolean> {
  const sent = checkWork.input.safeParse(input);
  const answer = sent.success ? await changeSchool(checkWork, sent.data) : null;
  return answer?.status === "ready";
}

export async function letGoAheadAction(
  input: Unchecked<z.input<typeof letGoAhead.input>>,
): Promise<boolean> {
  const sent = letGoAhead.input.safeParse(input);
  const answer = sent.success ? await changeSchool(letGoAhead, sent.data) : null;
  return answer?.status === "ready";
}

/** It's here on paper, with no photo of it. */
export async function handInOnPaperAction(
  input: Unchecked<{ assignmentId: string; enrollmentId: string }>,
): Promise<boolean> {
  const sent = handInFor.input.safeParse({ ...input, ending: null });
  const answer = sent.success ? await changeSchool(handInFor, sent.data) : null;
  return answer?.status === "ready";
}

/** They read it to their teacher, and nothing was listened to. One press is one reading, however often it's sent. */
export async function heardInPersonAction(
  key: Unchecked<string>,
  input: Unchecked<z.input<typeof heardInPerson.input>>,
): Promise<boolean> {
  const sent = heardInPerson.input.safeParse(input);

  const answer =
    sent.success && isUuid(key) ? await changeSchool(heardInPerson, sent.data, { key }) : null;

  return answer?.status === "ready";
}
