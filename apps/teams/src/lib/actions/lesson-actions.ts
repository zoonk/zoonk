"use server";

import { deleteExplanations } from "@zoonk/core/brands/changes/delete-explanations";
import { toPublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import {
  publishPreparedChanges,
  undoBrandChanges,
} from "@zoonk/core/brands/changes/publish-brand-changes";
import { refreshWhenNew } from "@zoonk/core/brands/changes/refresh-when-new";
import { addLessonPicture } from "@zoonk/core/brands/courses/add-lesson-picture";
import {
  type DrawnAnswer,
  type DrawnEditsInput,
  drawnAnswerSchema,
} from "@zoonk/core/brands/courses/drawn-edits-contract";
import { findLessonSources } from "@zoonk/core/brands/courses/find-lesson-sources";
import { type LessonDraft } from "@zoonk/core/brands/courses/lesson-draft-contract";
import { type PreviewAnswer, checkPreviewAnswer } from "@zoonk/core/brands/courses/lesson-preview";
import { publishLesson } from "@zoonk/core/brands/courses/publish-lesson";
import { type LineAsk, suggestLine } from "@zoonk/core/brands/courses/suggest-line";
import { askApi } from "@zoonk/core/follow-ups/ask-api";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { headers } from "next/headers";
import { openUploadAction } from "./document-actions";

/** A second or two, and longer when the API was asleep. */
const DRAWING_TIMEOUT_MS = 60_000;

/**
 * What the shared editor asks, bound to one company by the page that draws it. Core reads whose lesson it is and
 * who sends it again, so an id somebody changed answers like one that doesn't exist.
 */

export async function publishLessonAction(
  organizationId: Unchecked<string>,
  input: Unchecked<LessonDraft>,
) {
  return isUuid(organizationId)
    ? refreshWhenNew(await publishLesson({ input, organizationId }))
    : ({ status: "invalid" } as const);
}

/** Only the API has the browser that lays a drawing out, so it's asked as whoever pressed. */
export async function publishDrawnAction(
  organizationId: Unchecked<string>,
  edits: Unchecked<DrawnEditsInput>,
): Promise<DrawnAnswer> {
  if (!isUuid(organizationId)) {
    return { status: "invalid" };
  }

  const answer = await askApi({
    cookie: (await headers()).get("cookie") ?? "",
    input: { edits, organizationId },
    path: "drawn-lessons",
    timeoutMs: DRAWING_TIMEOUT_MS,
  });

  return refreshWhenNew(drawnAnswerSchema.parse(answer));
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

export async function deleteExplanationsAction(
  organizationId: Unchecked<string>,
  placeId: Unchecked<string>,
) {
  return isUuid(organizationId)
    ? refreshWhenNew(await deleteExplanations({ organizationId, placeId }))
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
  const upload = await openUploadAction(organizationId, fileName);
  return upload ? { status: "ready" as const, upload } : { status: "invalid" as const };
}
