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
import { refresh } from "next/cache";
import { z } from "zod";

/**
 * What someone else changed first is read again in the answer that says so. What was published needs
 * nothing: core expired what shows it, and a `refresh()` after that would keep the pages the browser
 * already prefetched as they were.
 */
function refreshWhenNew(answer: PublishAnswer): PublishAnswer {
  if (answer.status === "changed") {
    refresh();
  }

  return answer;
}

/** Changes something that's there, with what the person saw in it, so nobody's newer edit is lost. */
export async function publishEditAction(edit: Unchecked<SeenEdit>) {
  return refreshWhenNew(await publishEdits({ edits: [edit] }));
}

/** Adds, archives, hides or shows something, which replaces nobody's words. */
export async function publishChangeAction(
  change: Unchecked<
    | { archive: true; id: string; model: string }
    | { create: object; model: string }
    | { hide?: true; id: string; model: "AcademyCourse"; show?: true }
  >,
) {
  const result = await publishBrandChanges({ input: { fixes: [{ changes: [change] }] } });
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

export async function undoChangeAction(target: Unchecked<{ batchId: string } | { fixId: string }>) {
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

  return { status };
}
