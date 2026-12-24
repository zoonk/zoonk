import { runUnderHold } from "@zoonk/ai/provenance/hold";
import { describeCompany, saveFoundCompany } from "@zoonk/core/brands/pages/found-company";
import {
  assessPage,
  beginPage,
  closePage,
  findPageProducts,
  publishPage,
  searchPage,
} from "@zoonk/core/brands/pages/generation";
import {
  findProductsAgain,
  readSiteAgain,
  swapProducts,
} from "@zoonk/core/brands/pages/remake-page";
import { publishTranslatedPage, translatePage } from "@zoonk/core/brands/pages/translate-page";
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
export async function closePageStep(input: Parameters<typeof closePage>[0]) {
  "use step";
  return collectCourseContentTags(() => closePage(input));
}
export async function describeCompanyStep(input: Parameters<typeof describeCompany>[0]) {
  "use step";
  return describeCompany(input);
}
export async function saveFoundCompanyStep(input: Parameters<typeof saveFoundCompany>[0]) {
  "use step";
  return collectCourseContentTags(() => saveFoundCompany(input));
}
export async function findProductsAgainStep({
  holdId,
  ...input
}: Held<Parameters<typeof findProductsAgain>[0]>) {
  "use step";
  return runUnderHold(holdId, () => findProductsAgain(input));
}
export async function readSiteAgainStep({
  holdId,
  ...input
}: Held<Parameters<typeof readSiteAgain>[0]>) {
  "use step";
  return runUnderHold(holdId, () => readSiteAgain(input));
}
export async function swapProductsStep(input: Parameters<typeof swapProducts>[0]) {
  "use step";
  return collectCourseContentTags(() => swapProducts(input));
}
export async function findPageProductsStep({
  holdId,
  ...input
}: Held<Parameters<typeof findPageProducts>[0]>) {
  "use step";
  return runUnderHold(holdId, () => findPageProducts(input));
}
export async function publishPageStep(input: Parameters<typeof publishPage>[0]) {
  "use step";
  return collectCourseContentTags(() => publishPage(input));
}
export async function publishTranslatedPageStep(
  input: Parameters<typeof publishTranslatedPage>[0],
) {
  "use step";
  return collectCourseContentTags(() => publishTranslatedPage(input));
}
export async function searchPageStep({ holdId, ...input }: Held<Parameters<typeof searchPage>[0]>) {
  "use step";
  return runUnderHold(holdId, () => searchPage(input));
}
export async function translatePageStep({
  holdId,
  ...input
}: Held<Parameters<typeof translatePage>[0]>) {
  "use step";
  return runUnderHold(holdId, () => translatePage(input));
}
