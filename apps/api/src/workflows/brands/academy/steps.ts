import { runUnderHold } from "@zoonk/ai/provenance/hold";
import {
  checkAcademyGroup,
  draftAcademy,
  placeAcademy,
  publishAcademyGroup,
} from "@zoonk/core/brands/academy/draft-academy";
import { drawCoursePicture } from "@zoonk/core/brands/academy/draw-course-picture";
import {
  endAcademyWork,
  isMaterialArriving,
  listOwedAcademies,
  takeAcademyWork,
} from "@zoonk/core/brands/academy/owe-academy";
import { takeSetupFindings } from "@zoonk/core/brands/academy/take-setup-findings";
import {
  saveTranslatedAcademy,
  translateAcademy,
} from "@zoonk/core/brands/academy/translate-academy";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";

/** Null while nobody pays for the page, so it's Zoonk's. */
type Held<Input> = Input & { holdId: string | null };

export async function takeAcademyWorkStep(input: Parameters<typeof takeAcademyWork>[0]) {
  "use step";
  return collectCourseContentTags(() => takeAcademyWork(input));
}

export async function isMaterialArrivingStep(organizationId: string): Promise<boolean> {
  "use step";
  return isMaterialArriving(organizationId);
}

export async function takeSetupFindingsStep(organizationId: string) {
  "use step";
  return collectCourseContentTags(() => takeSetupFindings(organizationId));
}

export async function endAcademyWorkStep(input: Parameters<typeof endAcademyWork>[0]) {
  "use step";
  return collectCourseContentTags(() => endAcademyWork(input));
}

export async function draftAcademyStep({
  holdId,
  ...input
}: Held<Parameters<typeof draftAcademy>[0]>) {
  "use step";
  return runUnderHold(holdId, () => draftAcademy(input));
}

export async function placeAcademyStep(input: Parameters<typeof placeAcademy>[0]) {
  "use step";
  return collectCourseContentTags(() => placeAcademy(input));
}

export async function checkAcademyGroupStep({
  holdId,
  ...input
}: Held<Parameters<typeof checkAcademyGroup>[0]>) {
  "use step";
  return runUnderHold(holdId, () => checkAcademyGroup(input));
}

export async function publishAcademyGroupStep(input: Parameters<typeof publishAcademyGroup>[0]) {
  "use step";
  return collectCourseContentTags(() => publishAcademyGroup(input));
}

export async function drawCoursePictureStep({
  holdId,
  ...input
}: Held<Parameters<typeof drawCoursePicture>[0]>) {
  "use step";
  return collectCourseContentTags(() => runUnderHold(holdId, () => drawCoursePicture(input)));
}

export async function translateAcademyStep({
  holdId,
  ...input
}: Held<Parameters<typeof translateAcademy>[0]>) {
  "use step";
  return runUnderHold(holdId, () => translateAcademy(input));
}

export async function saveTranslatedAcademyStep(
  input: Parameters<typeof saveTranslatedAcademy>[0],
) {
  "use step";
  return collectCourseContentTags(() => saveTranslatedAcademy(input));
}

export async function listOwedAcademiesStep() {
  "use step";
  return listOwedAcademies();
}
