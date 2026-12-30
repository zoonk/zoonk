"use server";

import {
  rejectBrandChanges,
  withdrawBrandChanges,
} from "@zoonk/core/brands/changes/decide-brand-changes";
import { type PublishAnswer, toPublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import {
  publishBrandChanges,
  publishPreparedChanges,
  undoBrandChanges,
} from "@zoonk/core/brands/changes/publish-brand-changes";
import { type SeenEdit, publishEdits } from "@zoonk/core/brands/changes/publish-edits";
import { type LessonDraft } from "@zoonk/core/brands/courses/lesson-draft-contract";
import { publishLesson } from "@zoonk/core/brands/courses/publish-lesson";
import { publishBrandPage } from "@zoonk/core/brands/pages/publish-brand-page";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { showChange } from "./show-change";

/**
 * The page a change shows on is read again in the answer that says it's live, or that someone else
 * changed it first.
 */
function refreshWhenNew(answer: PublishAnswer): PublishAnswer {
  if (answer.status === "published" || answer.status === "changed") {
    showChange();
  }

  return answer;
}

/** Changes something that's there, with what the person saw in it, so nobody's newer edit is lost. */
export async function publishEditAction(edit: Unchecked<SeenEdit>) {
  return refreshWhenNew(await publishEdits({ edits: [edit] }));
}

/**
 * Changes a part of the company's page: its topics, what people do with a product, or an order. The
 * screen checks what's typed, so a refusal means a teammate took away what this person still saw.
 */
export async function publishPagePartAction(
  input: Unchecked<{
    /** One change in several edits, which goes live whole or not at all. */
    asOne?: boolean;
    edits: readonly SeenEdit[];
  }>,
) {
  const parsed = z.object({ asOne: z.boolean().optional(), edits: z.json() }).safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" } satisfies PublishAnswer;
  }

  const answer = await publishEdits({ asOne: parsed.data.asOne, edits: parsed.data.edits });
  return refreshWhenNew(answer.status === "invalid" ? { status: "changed" } : answer);
}

/** The same for several rows someone changed on one screen, live together. */
export async function publishEditsAction(edits: Unchecked<SeenEdit[]>) {
  return refreshWhenNew(await publishEdits({ edits }));
}

/** Adds, archives, brings back, hides or shows something, which replaces nobody's words, once for each `requestKey`. */
export async function publishChangeAction(
  change: Unchecked<
    | { archive: true; id: string; model: string }
    | { create: object; id?: string; model: string }
    | { hide?: true; id: string; model: "AcademyCourse"; show?: true }
    | { id: string; model: "Product"; restore: true }
  >,
  requestKey: Unchecked<string>,
) {
  const result = await publishBrandChanges({
    input: { fixes: [{ changes: [change] }], requestKey },
  });

  return refreshWhenNew(toPublishAnswer(result));
}

/** What our AI explained for answers people typed goes for good, so it isn't part of a lesson's draft. */
export async function deleteExplanationsAction(placeId: Unchecked<string>) {
  const change = { forget: true, id: placeId, model: "AnswerExplanation" };
  const result = await publishBrandChanges({ input: { fixes: [{ changes: [change] }] } });
  return refreshWhenNew(toPublishAnswer(result));
}

export async function publishLessonAction(input: Unchecked<LessonDraft>) {
  return refreshWhenNew(await publishLesson({ input }));
}

export async function publishPageAction(
  edit: Unchecked<Pick<SeenEdit, "was"> & { language: string; set: SeenEdit["was"] }>,
) {
  return refreshWhenNew(await publishBrandPage({ edit }));
}

/** Asks again whether an edit's new pictures or audio are ready, and publishes it once they are. */
export async function finishChangeAction(batchId: Unchecked<string>) {
  return isUuid(batchId)
    ? refreshWhenNew(toPublishAnswer(await publishPreparedChanges({ batchId })))
    : ({ status: "invalid" } as const);
}

export async function undoChangeAction(
  target: Unchecked<({ batchId: string } | { fixId: string }) & { requestKey: string }>,
) {
  return refreshWhenNew(toPublishAnswer(await undoBrandChanges({ input: target })));
}

const closeSchema = z.object({ as: z.enum(["reject", "withdraw"]), batchId: uuidSchema() });

/** Turns down what waits, or takes back what this person or their AI proposed. */
export async function closeChangesAction(
  input: Unchecked<{ as: "reject" | "withdraw"; batchId: string }>,
) {
  const parsed = closeSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "notFound" as const };
  }

  const { as, batchId } = parsed.data;
  const close = as === "reject" ? rejectBrandChanges : withdrawBrandChanges;
  const { status } = await close({ batchId });

  if (status === "decided") {
    showChange();
  }

  return { status };
}
