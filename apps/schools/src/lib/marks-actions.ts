"use server";

import { runChange } from "@/lib/run-change";
import { askSchoolNow } from "@zoonk/core/schools/access/run-school-capability";
import { changeCalmTime } from "@zoonk/core/schools/marks/calm-time";
import {
  changeClosedMark,
  closeTerm,
  saveBroughtResult,
  shareTerm,
  takeBackTerm,
} from "@zoonk/core/schools/marks/close-term";
import {
  addMarkColumn,
  askForMissing,
  changeMarkColumn,
  removeMarkColumn,
} from "@zoonk/core/schools/marks/columns";
import { decideYear } from "@zoonk/core/schools/marks/council";
import { startDraftingComments } from "@zoonk/core/schools/marks/draft-comment";
import { closeClassYear } from "@zoonk/core/schools/marks/papers";
import { draftComments, saveComment, seeReports } from "@zoonk/core/schools/marks/reports";
import { saveMarks } from "@zoonk/core/schools/marks/save-marks";
import { shareYear, takeBackYear } from "@zoonk/core/schools/marks/share-year";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function saveMarksAction(sent: Unchecked<z.input<typeof saveMarks.input>>) {
  return runChange(saveMarks, sent);
}

export async function addColumnAction(sent: Unchecked<z.input<typeof addMarkColumn.input>>) {
  return runChange(addMarkColumn, sent);
}

export async function changeColumnAction(sent: Unchecked<z.input<typeof changeMarkColumn.input>>) {
  return runChange(changeMarkColumn, sent);
}

export async function removeColumnAction(sent: Unchecked<z.input<typeof removeMarkColumn.input>>) {
  return runChange(removeMarkColumn, sent);
}

export async function askForMissingAction(sent: Unchecked<z.input<typeof askForMissing.input>>) {
  return runChange(askForMissing, sent);
}

export async function closeTermAction(sent: Unchecked<z.input<typeof closeTerm.input>>) {
  return runChange(closeTerm, sent);
}

export async function changeClosedMarkAction(
  sent: Unchecked<z.input<typeof changeClosedMark.input>>,
) {
  return runChange(changeClosedMark, sent);
}

export async function shareTermAction(sent: Unchecked<z.input<typeof shareTerm.input>>) {
  return runChange(shareTerm, sent);
}

export async function takeBackTermAction(sent: Unchecked<z.input<typeof takeBackTerm.input>>) {
  return runChange(takeBackTerm, sent);
}

export async function saveBroughtAction(sent: Unchecked<z.input<typeof saveBroughtResult.input>>) {
  return runChange(saveBroughtResult, sent);
}

export async function saveCommentAction(sent: Unchecked<z.input<typeof saveComment.input>>) {
  return runChange(saveComment, sent);
}

/** Owes the drafts, then asks for them to be written now. */
export async function draftCommentsAction(sent: Unchecked<z.input<typeof draftComments.input>>) {
  const answer = await runChange(draftComments, sent);

  if (answer.status === "ready") {
    startDraftingComments();
  }

  return answer;
}

/** The drafts as they are this second, while some are being written. */
export async function readDraftsAction(sent: Unchecked<z.input<typeof seeReports.input>>) {
  const parsed = seeReports.input.safeParse(sent);
  const answer = parsed.success ? await askSchoolNow(seeReports, parsed.data) : null;

  return answer?.status === "ready"
    ? answer.data.students.map(({ enrollmentId, state, text }) => ({ enrollmentId, state, text }))
    : [];
}

export async function decideYearAction(sent: Unchecked<z.input<typeof decideYear.input>>) {
  return runChange(decideYear, sent);
}

export async function closeClassYearAction(sent: Unchecked<z.input<typeof closeClassYear.input>>) {
  return runChange(closeClassYear, sent);
}

export async function changeCalmTimeAction(sent: Unchecked<z.input<typeof changeCalmTime.input>>) {
  return runChange(changeCalmTime, sent);
}

export async function shareYearAction(sent: Unchecked<z.input<typeof shareYear.input>>) {
  return runChange(shareYear, sent);
}

export async function takeBackYearAction(sent: Unchecked<z.input<typeof takeBackYear.input>>) {
  return runChange(takeBackYear, sent);
}
