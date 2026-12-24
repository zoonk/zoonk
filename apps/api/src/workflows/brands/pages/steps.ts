import { runUnderHold } from "@zoonk/ai/provenance/hold";
import {
  describeCompany,
  findCompanyProducts,
  saveFoundCompany,
} from "@zoonk/core/brands/pages/found-company";
import {
  assessPage,
  beginPage,
  checkPiece,
  closePage,
  publishWords,
  searchPage,
  writePage,
  writePiece,
} from "@zoonk/core/brands/pages/generation";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";

/** Null while nobody pays for the page, so it's Zoonk's. */
type Held<Input> = Input & { holdId: string | null };

export async function assessPageStep({ holdId, ...input }: Held<Parameters<typeof assessPage>[0]>) {
  "use step";
  return collectCourseContentTags(() => runUnderHold(holdId, () => assessPage(input)));
}
export async function beginPageStep(input: Parameters<typeof beginPage>[0]) {
  "use step";
  return collectCourseContentTags(() => beginPage(input));
}
export async function checkPieceStep({ holdId, ...input }: Held<Parameters<typeof checkPiece>[0]>) {
  "use step";
  return collectCourseContentTags(() => runUnderHold(holdId, () => checkPiece(input)));
}
export async function closePageStep(input: Parameters<typeof closePage>[0]) {
  "use step";
  return collectCourseContentTags(() => closePage(input));
}
export async function describeCompanyStep(input: Parameters<typeof describeCompany>[0]) {
  "use step";
  return describeCompany(input);
}
export async function findCompanyProductsStep(input: Parameters<typeof findCompanyProducts>[0]) {
  "use step";
  return findCompanyProducts(input);
}
export async function saveFoundCompanyStep(input: Parameters<typeof saveFoundCompany>[0]) {
  "use step";
  return collectCourseContentTags(() => saveFoundCompany(input));
}
export async function publishWordsStep(input: Parameters<typeof publishWords>[0]) {
  "use step";
  return collectCourseContentTags(() => publishWords(input));
}
export async function searchPageStep({ holdId, ...input }: Held<Parameters<typeof searchPage>[0]>) {
  "use step";
  return runUnderHold(holdId, () => searchPage(input));
}
export async function writePageStep({ holdId, ...input }: Held<Parameters<typeof writePage>[0]>) {
  "use step";
  return runUnderHold(holdId, () => writePage(input));
}
export async function writePieceStep({ holdId, ...input }: Held<Parameters<typeof writePiece>[0]>) {
  "use step";
  return runUnderHold(holdId, () => writePiece(input));
}
