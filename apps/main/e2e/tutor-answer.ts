import { type Page, type Route } from "@playwright/test";
import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { getPlanChangeQuote } from "@zoonk/core/plans/_utils/plan-change-quote";
import { anyPlanOperationSchema } from "@zoonk/core/plans/plan-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { prisma } from "@zoonk/db";
import { planChangeFixture } from "@zoonk/testing/fixtures/goals";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { z } from "zod";

function uiMessageEvent(event: object) {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export function fulfillTutorAnswer(
  route: Route,
  answer: string,
  parts: { data: unknown; type: `data-${string}` }[] = [],
) {
  return route.fulfill({
    body: [
      uiMessageEvent({ type: "start" }),
      uiMessageEvent({ id: "answer", type: "text-start" }),
      uiMessageEvent({ delta: answer, id: "answer", type: "text-delta" }),
      uiMessageEvent({ id: "answer", type: "text-end" }),
      ...parts.map((part) => uiMessageEvent(part)),
      uiMessageEvent({ type: "finish" }),
      "data: [DONE]\n\n",
    ].join(""),
    headers: {
      "Cache-Control": "no-cache",
      "Content-Type": "text/event-stream",
      "x-vercel-ai-ui-message-stream": "v1",
    },
    status: 200,
  });
}

type BuddyAnswer = { answer: string; planChange?: PlanChangeView; toolOffer?: TutorToolOffer };

/**
 * E2E has no model, so the answer is the one part stubbed: it saves what the model's run would have
 * and streams it. The question itself goes to the real API, which creates its conversation.
 */
export async function stubBuddy({ answers, page }: { answers: BuddyAnswer[]; page: Page }) {
  const asked: { question: string }[] = [];
  const queue = [...answers];

  await page.route("**/v1/questions/*/answers", async (route) => {
    const answering = /\/questions\/(?<id>[^/]+)\/answers/u.exec(route.request().url());
    const questionId = answering?.groups?.id;
    const next = queue.shift() ?? { answer: "Okay." };

    const saved = await prisma.lessonQuestion.update({
      data: {
        answer: next.answer,
        planChangeId: next.planChange?.id,
        status: "completed",
        toolOffer: next.toolOffer,
      },
      where: { id: questionId },
    });

    asked.push({ question: saved.question });

    const parts = [
      next.planChange && { data: next.planChange, type: "data-plan-change" as const },
      next.toolOffer && { data: next.toolOffer, type: "data-tool-offer" as const },
    ].filter((part) => part !== undefined);

    await fulfillTutorAnswer(route, next.answer, parts);
  });

  return asked;
}

const proposalPayloadSchema = z.object({ operations: z.array(anyPlanOperationSchema) });

export function toProposal(change: {
  createdAt: Date;
  id: string;
  payload: unknown;
}): PlanChangeView {
  const { operations } = proposalPayloadSchema.parse(change.payload);

  return {
    behind: null,
    canApply: true,
    canUndo: false,
    createdAt: change.createdAt.toISOString(),
    days: null,
    effect: null,
    examDocument: "notice",
    id: change.id,
    kind: "edited",
    lessonsSkipped: 0,
    officialDate: null,
    operations,
    quote: getPlanChangeQuote(null),
    // A change read from the learner's words is said from what it does, never the model's words.
    reason: null,
    seen: false,
    source: "planEdit",
    status: "proposed",
    todaySession: null,
  };
}

/** How many days after UTC's today the rest day is: no time zone's date is more than a day off. */
const REST_DAY_DAYS_AHEAD = 2;

export async function proposeFutureRestDay(planId: string) {
  const day = new Date(toUTCMidnight(new Date()).getTime() + REST_DAY_DAYS_AHEAD * MS_PER_DAY);
  const name = day.toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" });
  const weekday = day.getUTCDay();

  const change = await planChangeFixture({
    kind: "edited",
    payload: {
      operations: [{ kind: "setWeekdayMinutes", minutes: 0, weekdays: [weekday] }],
      source: "planEdit",
    },
    planId,
    reason: `${name}s are off.`,
    status: "proposed",
  });

  return { change, name, weekday };
}
