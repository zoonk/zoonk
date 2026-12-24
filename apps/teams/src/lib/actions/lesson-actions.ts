"use server";

import { type PublishAnswer, toPublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import {
  publishBrandChanges,
  publishPreparedChanges,
  undoBrandChanges,
} from "@zoonk/core/brands/changes/publish-brand-changes";
import { addLessonPicture } from "@zoonk/core/brands/courses/add-lesson-picture";
import { findLessonSources } from "@zoonk/core/brands/courses/find-lesson-sources";
import { type LessonDraft } from "@zoonk/core/brands/courses/lesson-draft-contract";
import { type PreviewAnswer, checkPreviewAnswer } from "@zoonk/core/brands/courses/lesson-preview";
import { publishLesson } from "@zoonk/core/brands/courses/publish-lesson";
import { type LineAsk, suggestLine } from "@zoonk/core/brands/courses/suggest-line";
import { showChange } from "@zoonk/core/cache/show-change";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { openUploadAction } from "./document-actions";

/**
 * What the shared editor asks, bound to one company by the page that draws it. Core reads whose lesson it is and
 * who sends it again, so an id somebody changed answers like one that doesn't exist.
 */

function refreshWhenNew(answer: PublishAnswer): PublishAnswer {
  if (answer.status === "published" || answer.status === "changed") {
    showChange();
  }

  return answer;
}

export async function publishLessonAction(
  organizationId: Unchecked<string>,
  input: Unchecked<LessonDraft>,
) {
  return isUuid(organizationId)
    ? refreshWhenNew(await publishLesson({ input, organizationId }))
    : ({ status: "invalid" } as const);
}

export async function finishChangeAction(
  organizationId: Unchecked<string>,
  batchId: Unchecked<string>,
) {
  return isUuid(organizationId) && isUuid(batchId)
    ? refreshWhenNew(toPublishAnswer(await publishPreparedChanges({ batchId, organizationId })))
    : ({ status: "invalid" } as const);
}

export async function undoChangeAction(
  organizationId: Unchecked<string>,
  target: Unchecked<{ batchId: string } | { fixId: string }>,
) {
  return isUuid(organizationId)
    ? refreshWhenNew(toPublishAnswer(await undoBrandChanges({ input: target, organizationId })))
    : ({ status: "invalid" } as const);
}

/** What our AI explained for answers people typed goes for good, so it isn't part of a lesson's draft. */
export async function deleteExplanationsAction(
  organizationId: Unchecked<string>,
  placeId: Unchecked<string>,
) {
  const change = { forget: true, id: placeId, model: "AnswerExplanation" };

  return isUuid(organizationId)
    ? refreshWhenNew(
        toPublishAnswer(
          await publishBrandChanges({ input: { fixes: [{ changes: [change] }] }, organizationId }),
        ),
      )
    : ({ status: "invalid" } as const);
}

export async function addPictureAction(organizationId: Unchecked<string>, input: unknown) {
  return isUuid(organizationId)
    ? addLessonPicture({ input, organizationId })
    : ({ status: "notFound" } as const);
}

export async function findSourcesAction(
  organizationId: Unchecked<string>,
  lessonId: Unchecked<string>,
  words: Unchecked<string>,
) {
  return isUuid(organizationId)
    ? findLessonSources({ lessonId, organizationId, words })
    : ({ status: "notFound" } as const);
}

export async function suggestLineAction(
  organizationId: Unchecked<string>,
  ask: Unchecked<LineAsk>,
) {
  return isUuid(organizationId)
    ? suggestLine({ ask, organizationId })
    : ({ status: "notFound" } as const);
}

export async function checkPreviewAction(
  organizationId: Unchecked<string>,
  input: Unchecked<PreviewAnswer>,
) {
  return isUuid(organizationId)
    ? checkPreviewAnswer({ input, organizationId })
    : ({ status: "notFound" } as const);
}

export async function createUploadAction(
  organizationId: Unchecked<string>,
  fileName: Unchecked<string>,
) {
  return openUploadAction(organizationId, fileName);
}
