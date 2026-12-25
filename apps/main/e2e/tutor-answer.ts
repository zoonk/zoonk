import { type Page, type Route } from "@playwright/test";
import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { pathOperationSchema } from "@zoonk/core/plans/path-plan-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { planChangeFixture } from "@zoonk/testing/fixtures/plan-changes";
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

    const saved = foundRow(
      await db
        .update(tables.lessonQuestions)
        .set({
          answer: next.answer,
          planChangeId: next.planChange?.id,
          status: "completed",
          toolOffer: next.toolOffer,
        })
        .where(eq(tables.lessonQuestions.id, questionId ?? ""))
        .returning(),
    );

    asked.push({ question: saved.question });

    const parts = [
      next.planChange && { data: next.planChange, type: "data-plan-change" as const },
      next.toolOffer && { data: next.toolOffer, type: "data-tool-offer" as const },
    ].filter((part) => part !== undefined);

    await fulfillTutorAnswer(route, next.answer, parts);
  });

  return asked;
}

const proposalPayloadSchema = z.object({ operations: z.array(pathOperationSchema) });

export function toProposal(change: {
  createdAt: Date;
  id: string;
  payload: unknown;
}): PlanChangeView {
  const { operations } = proposalPayloadSchema.parse(change.payload);

  return {
    canApply: true,
    canUndo: false,
    createdAt: change.createdAt.toISOString(),
    effect: null,
    examDocument: "notice",
    id: change.id,
    kind: "edited",
    lessonsKnown: 0,
    officialDate: null,
    operations,
    quote: null,
    // A change read from the learner's words is said from what it does, never the model's words.
    reason: null,
    source: "planEdit",
    status: "proposed",
  };
}

/** A change to longer practice, as the buddy proposes it: it fits any goal's path. */
export function proposeMorePractice(planId: string) {
  return planChangeFixture({
    kind: "edited",
    payload: {
      operations: [{ amount: "more", kind: "setPractice", until: null }],
      source: "planEdit",
    },
    planId,
    status: "proposed",
  });
}
