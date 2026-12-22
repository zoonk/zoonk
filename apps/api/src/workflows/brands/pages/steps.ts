import {
  assessPage,
  beginPage,
  checkPiece,
  closePage,
  publishWords,
  saveIdentity,
  searchPage,
  writePage,
  writePiece,
} from "@zoonk/core/brands/pages/generation";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";

export async function assessPageStep(input: Parameters<typeof assessPage>[0]) {
  "use step";
  return collectCourseContentTags(() => assessPage(input));
}
export async function beginPageStep(input: Parameters<typeof beginPage>[0]) {
  "use step";
  return collectCourseContentTags(() => beginPage(input));
}
export async function checkPieceStep(input: Parameters<typeof checkPiece>[0]) {
  "use step";
  return collectCourseContentTags(() => checkPiece(input));
}
export async function closePageStep(input: Parameters<typeof closePage>[0]) {
  "use step";
  return collectCourseContentTags(() => closePage(input));
}
export async function publishWordsStep(input: Parameters<typeof publishWords>[0]) {
  "use step";
  return collectCourseContentTags(() => publishWords(input));
}
export async function saveIdentityStep(input: Parameters<typeof saveIdentity>[0]) {
  "use step";
  return collectCourseContentTags(() => saveIdentity(input));
}
export async function searchPageStep(input: Parameters<typeof searchPage>[0]) {
  "use step";
  return searchPage(input);
}
export async function writePageStep(input: Parameters<typeof writePage>[0]) {
  "use step";
  return writePage(input);
}
export async function writePieceStep(input: Parameters<typeof writePiece>[0]) {
  "use step";
  return writePiece(input);
}
