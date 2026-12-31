"use server";

import { runTeamsCapability } from "@zoonk/core/teams/access/run-teams-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { addLanguage, updateLanguage } from "@zoonk/core/teams/languages/add-language";
import { addWordsLanguage } from "@zoonk/core/teams/languages/add-words-language";
import { approveEdition } from "@zoonk/core/teams/languages/approve-edition";
import { askColleague } from "@zoonk/core/teams/notes/ask-colleague";
import { findColleagues } from "@zoonk/core/teams/people/find-colleagues";
import { addLesson } from "@zoonk/core/teams/trainings/add-lesson";
import { answerCourseQuestion } from "@zoonk/core/teams/trainings/answer-question";
import {
  approveTraining,
  changeTraining,
  markLessonRead,
  retireTraining,
} from "@zoonk/core/teams/trainings/change-training";
import { checkCourse } from "@zoonk/core/teams/trainings/check-course";
import { setOpeningPractice } from "@zoonk/core/teams/trainings/opening-practice";
import {
  dropCourseChanges,
  publishCourseChanges,
} from "@zoonk/core/teams/trainings/publish-changes";
import { setCourseMark, writeCourseTest } from "@zoonk/core/teams/trainings/set-course-test";
import { settlePoints } from "@zoonk/core/teams/trainings/settle-points";
import { askToSign, setCoursePolicy } from "@zoonk/core/teams/trainings/signing";
import { type Sorted, sortNeed } from "@zoonk/core/teams/trainings/sort-need";
import { startBlankCourse, startCourse } from "@zoonk/core/teams/trainings/start-course";
import { takeLibraryCourse } from "@zoonk/core/teams/trainings/take-library-course";
import { writeWhatFailed } from "@zoonk/core/teams/trainings/write-again";
import { writeCourse } from "@zoonk/core/teams/trainings/write-course";
import { addPoints, changeInWords } from "@zoonk/core/teams/trainings/write-points";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type Input, NOT_FOUND, changeFor } from "./change-for";

export async function findColleaguesAction(
  company: Unchecked<string>,
  search: Unchecked<string>,
): Promise<{ id: string; name: string }[] | null> {
  if (typeof company !== "string") {
    return null;
  }

  const found = await runTeamsCapability({ capability: findColleagues, company, sent: { search } });
  return found.status === "ready" ? findColleagues.output.parse(found.data) : null;
}

/** It calls a model, so only a press asks. */
export async function sortNeedAction(
  company: Unchecked<string>,
  input: Unchecked<{ hasDocuments: boolean; words: string }>,
): Promise<TeamsAnswer<Sorted>> {
  return typeof company === "string"
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its own schema reads what was sent.
      sortNeed({ company, input: input as { hasDocuments: boolean; words: string } })
    : NOT_FOUND;
}

export async function startCourseAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof startCourse>>,
) {
  return changeFor(startCourse, company, input);
}

export async function startBlankAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof startBlankCourse>>,
) {
  return changeFor(startBlankCourse, company, input);
}

export async function addLessonAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof addLesson>>,
) {
  return changeFor(addLesson, company, input);
}

export async function takeLibraryAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof takeLibraryCourse>>,
) {
  return changeFor(takeLibraryCourse, company, input);
}

export async function answerQuestionAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof answerCourseQuestion>>,
) {
  return changeFor(answerCourseQuestion, company, input);
}

export async function askColleagueAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof askColleague>>,
) {
  return changeFor(askColleague, company, input);
}

export async function settlePointsAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof settlePoints>>,
) {
  return changeFor(settlePoints, company, input);
}

export async function addPointsAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof addPoints>>,
) {
  return changeFor(addPoints, company, input);
}

export async function changeInWordsAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeInWords>>,
) {
  return changeFor(changeInWords, company, input);
}

export async function markLessonReadAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof markLessonRead>>,
) {
  return changeFor(markLessonRead, company, input);
}

export async function approveTrainingAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof approveTraining>>,
) {
  return changeFor(approveTraining, company, input);
}

export async function approveEditionAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof approveEdition>>,
) {
  return changeFor(approveEdition, company, input);
}

export async function changeTrainingAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof changeTraining>>,
) {
  return changeFor(changeTraining, company, input);
}

export async function writeCourseTestAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof writeCourseTest>>,
) {
  return changeFor(writeCourseTest, company, input);
}

export async function setCourseMarkAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof setCourseMark>>,
) {
  return changeFor(setCourseMark, company, input);
}

export async function askToSignAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof askToSign>>,
) {
  return changeFor(askToSign, company, input);
}

export async function setCoursePolicyAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof setCoursePolicy>>,
) {
  return changeFor(setCoursePolicy, company, input);
}

export async function setOpeningPracticeAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof setOpeningPractice>>,
) {
  return changeFor(setOpeningPractice, company, input);
}

export async function retireTrainingAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof retireTraining>>,
) {
  return changeFor(retireTraining, company, input);
}

export async function checkCourseAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof checkCourse>>,
) {
  return changeFor(checkCourse, company, input);
}

export async function writeAgainAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof writeWhatFailed>>,
) {
  return changeFor(writeWhatFailed, company, input);
}

/** @lintignore The step that names a new course's lessons presses it. */
export async function writeCourseAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof writeCourse>>,
) {
  return changeFor(writeCourse, company, input);
}

export async function publishChangesAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof publishCourseChanges>>,
) {
  return changeFor(publishCourseChanges, company, input);
}

export async function dropChangesAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof dropCourseChanges>>,
) {
  return changeFor(dropCourseChanges, company, input);
}

export async function addLanguageAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof addLanguage>>,
) {
  return changeFor(addLanguage, company, input);
}

export async function addWordsLanguageAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof addWordsLanguage>>,
) {
  return changeFor(addWordsLanguage, company, input);
}

export async function updateLanguageAction(
  company: Unchecked<string>,
  input: Unchecked<Input<typeof updateLanguage>>,
) {
  return changeFor(updateLanguage, company, input);
}
