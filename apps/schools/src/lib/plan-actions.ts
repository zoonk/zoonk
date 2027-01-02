"use server";

import { type ChangeAnswer, runChange } from "@/lib/run-change";
import { askQuestions, askRoundQuestions } from "@zoonk/core/schools/library/ask-questions";
import { askPlanChange } from "@zoonk/core/schools/teaching/ask-plan-change";
import {
  answerNewerPlan,
  changePlanLinks,
  undoPlanChange,
} from "@zoonk/core/schools/teaching/change-plan";
import { planOwnVersion, plannedVersionSchema } from "@zoonk/core/schools/teaching/own-versions";
import { itemToPlanSchema, planItem } from "@zoonk/core/schools/teaching/plan-item";
import { planOwnTopic, writePlanWords } from "@zoonk/core/schools/teaching/plan-own-topic";
import { answerPlan, sendPlans } from "@zoonk/core/schools/teaching/review-plans";
import { movePlan, removePlan, savePlans } from "@zoonk/core/schools/teaching/save-plan";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export async function savePlansAction(sent: Unchecked<z.input<typeof savePlans.input>>) {
  return runChange(savePlans, sent);
}

/** Three more questions on each of these, written for everyone. */
export async function askQuestionsAction(
  key: Unchecked<string>,
  sent: Unchecked<z.input<typeof askQuestions.input>>,
) {
  return runChange(askQuestions, sent, key);
}

/** The same for an office's test of many classes. */
export async function askRoundQuestionsAction(
  key: Unchecked<string>,
  sent: Unchecked<z.input<typeof askRoundQuestions.input>>,
) {
  return runChange(askRoundQuestions, sent, key);
}

/** A topic for a class, on the time it came from or its next empty one. */
export async function planItemAction(sent: Unchecked<z.input<typeof itemToPlanSchema>>) {
  const parsed = itemToPlanSchema.safeParse(sent);

  return parsed.success
    ? planItem(parsed.data)
    : ({ message: parsed.error.message, status: "invalid" } as const);
}

/** Theirs from another class. What's in it is read again on the server, never sent from here. */
export async function planOwnVersionAction(
  sent: Unchecked<z.input<typeof plannedVersionSchema>>,
): Promise<ChangeAnswer<{ revision: number }>> {
  const parsed = plannedVersionSchema.safeParse(sent);

  return parsed.success
    ? planOwnVersion(parsed.data)
    : { message: parsed.error.message, status: "invalid" };
}

/** A topic in the teacher's own words, for what no curriculum has. */
export async function planOwnTopicAction(sent: Unchecked<z.input<typeof planOwnTopic.input>>) {
  return runChange(planOwnTopic, sent);
}

export async function writePlanWordsAction(sent: Unchecked<z.input<typeof writePlanWords.input>>) {
  return runChange(writePlanWords, sent);
}

export async function removePlanAction(sent: Unchecked<z.input<typeof removePlan.input>>) {
  return runChange(removePlan, sent);
}

export async function movePlanAction(sent: Unchecked<z.input<typeof movePlan.input>>) {
  return runChange(movePlan, sent);
}

const askedSchema = z.strictObject({
  revision: z.number(),
  said: z.string(),
  sessionId: uuidSchema(),
});

/** The teacher waits for this one: it's the only button here a model answers. */
export async function changePlanAction(sent: Unchecked<z.input<typeof askedSchema>>) {
  const parsed = askedSchema.safeParse(sent);
  return parsed.success ? askPlanChange(parsed.data) : ({ status: "notFound" } as const);
}

export async function changePlanLinksAction(
  sent: Unchecked<z.input<typeof changePlanLinks.input>>,
) {
  return runChange(changePlanLinks, sent);
}

export async function undoPlanAction(sent: Unchecked<z.input<typeof undoPlanChange.input>>) {
  return runChange(undoPlanChange, sent);
}

export async function answerNewerPlanAction(
  sent: Unchecked<z.input<typeof answerNewerPlan.input>>,
) {
  return runChange(answerNewerPlan, sent);
}

export async function answerPlanAction(sent: Unchecked<z.input<typeof answerPlan.input>>) {
  return runChange(answerPlan, sent);
}

const MOST_CLASSES = 40;

/** Each class is its own change, since two of a teacher's classes may be in two schools. */
async function inTurn<Input>(
  inputs: readonly Input[],
  run: (input: Input) => Promise<ChangeAnswer<object>>,
): Promise<ChangeAnswer<object>> {
  return inputs.reduce<Promise<ChangeAnswer<object>>>(
    async (earlier, input) => {
      const answer = await earlier;
      return answer.status === "ready" ? run(input) : answer;
    },
    Promise.resolve({ data: {}, status: "ready" }),
  );
}

const weekSchema = z.array(savePlans.input).max(MOST_CLASSES);

export async function keepWeekAction(sent: Unchecked<z.input<typeof weekSchema>>) {
  const parsed = weekSchema.safeParse(sent);

  return parsed.success
    ? inTurn(parsed.data, (input) => runChange(savePlans, input))
    : { message: parsed.error.message, status: "invalid" as const };
}

const sendSchema = z.array(sendPlans.input).max(MOST_CLASSES);

export async function sendPlansAction(sent: Unchecked<z.input<typeof sendSchema>>) {
  const parsed = sendSchema.safeParse(sent);

  return parsed.success
    ? inTurn(parsed.data, (input) => runChange(sendPlans, input))
    : { message: parsed.error.message, status: "invalid" as const };
}
