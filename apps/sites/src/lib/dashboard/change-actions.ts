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
import {
  type LessonEdits,
  publishLessonEdits,
} from "@zoonk/core/brands/courses/publish-lesson-edits";
import { publishBrandPage } from "@zoonk/core/brands/pages/publish-brand-page";
import { refresh } from "next/cache";

/**
 * The page a change shows on is read again in the answer that says it's live, or that someone else
 * changed it first.
 */
function refreshWhenNew(answer: PublishAnswer): PublishAnswer {
  if (answer.status === "published" || answer.status === "changed") {
    refresh();
  }

  return answer;
}

/** Changes something that's there, with what the person saw in it, so nobody's newer edit is lost. */
export async function publishEditAction(edit: SeenEdit) {
  return refreshWhenNew(await publishEdits({ edits: [edit] }));
}

/** Adds or archives something, which replaces nobody's words. */
export async function publishChangeAction(
  change: { archive: true; id: string; model: string } | { create: object; model: string },
) {
  const result = await publishBrandChanges({ input: { fixes: [{ changes: [change] }] } });
  return refreshWhenNew(toPublishAnswer(result));
}

export async function publishLessonAction(input: LessonEdits) {
  return refreshWhenNew(await publishLessonEdits({ input }));
}

export async function publishPageAction(
  edit: Pick<SeenEdit, "was"> & { language: string; set: SeenEdit["was"] },
) {
  return refreshWhenNew(await publishBrandPage({ edit }));
}

/** Asks again whether an edit's new pictures or audio are ready, and publishes it once they are. */
export async function finishChangeAction(batchId: string) {
  return refreshWhenNew(toPublishAnswer(await publishPreparedChanges({ batchId })));
}

export async function undoChangeAction(target: { batchId: string } | { fixId: string }) {
  return refreshWhenNew(toPublishAnswer(await undoBrandChanges({ input: target })));
}

/** Turns down what waits, or takes back what this person or their AI proposed. */
export async function closeChangesAction({
  as,
  batchId,
}: {
  as: "reject" | "withdraw";
  batchId: string;
}) {
  const close = as === "reject" ? rejectBrandChanges : withdrawBrandChanges;
  const { status } = await close({ batchId });

  if (status === "decided") {
    refresh();
  }

  return { status };
}
