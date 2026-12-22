"use server";

import {
  rejectBrandChanges,
  withdrawBrandChanges,
} from "@zoonk/core/brands/changes/decide-brand-changes";
import { toPublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import {
  publishBrandChanges,
  publishPreparedChanges,
  undoBrandChanges,
} from "@zoonk/core/brands/changes/publish-brand-changes";
import {
  type LessonEdits,
  publishLessonEdits,
} from "@zoonk/core/brands/courses/publish-lesson-edits";
import { type BrandPageEdit, publishBrandPage } from "@zoonk/core/brands/pages/publish-brand-page";
import { refresh } from "next/cache";

/** The page a change shows on is read again in the answer that says it's live. */
function refreshWhenLive<Answer extends { status: string }>(answer: Answer): Answer {
  if (answer.status === "published") {
    refresh();
  }

  return answer;
}

/** One change to a course, its chapters or its lessons, which the change engine checks. */
export async function publishChangeAction(change: { [operation: string]: unknown; model: string }) {
  const result = await publishBrandChanges({ input: { fixes: [{ changes: [change] }] } });
  return refreshWhenLive(toPublishAnswer(result));
}

export async function publishLessonAction(input: LessonEdits) {
  return refreshWhenLive(await publishLessonEdits({ input }));
}

export async function publishPageAction(edit: BrandPageEdit) {
  return refreshWhenLive(await publishBrandPage({ edit }));
}

/** Asks again whether an edit's new pictures or audio are ready, and publishes it once they are. */
export async function finishChangeAction(batchId: string) {
  return refreshWhenLive(toPublishAnswer(await publishPreparedChanges({ batchId })));
}

export async function undoChangeAction(target: { batchId: string } | { fixId: string }) {
  return refreshWhenLive(toPublishAnswer(await undoBrandChanges({ input: target })));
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
