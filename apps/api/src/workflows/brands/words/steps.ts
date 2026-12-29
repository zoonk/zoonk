import { describePictures } from "@zoonk/core/brands/words/describe-pictures";
import { findBrandLinks, giveUpOnLinks } from "@zoonk/core/brands/words/find-links";
import { organizeTopics, takeTopicWork } from "@zoonk/core/brands/words/organize-topics";
import {
  listBrandsOwedWords,
  settleProduct,
  takePictures,
  takeProducts,
} from "@zoonk/core/brands/words/owed-words";
import {
  describeProductWords,
  findProductWork,
  translateProductWords,
} from "@zoonk/core/brands/words/write-product-words";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";

export async function listBrandsOwedWordsStep() {
  "use step";
  return listBrandsOwedWords();
}

export async function findBrandLinksStep(organizationId: string) {
  "use step";
  return collectCourseContentTags(() => findBrandLinks(organizationId));
}

export async function giveUpOnLinksStep(organizationId: string) {
  "use step";
  return giveUpOnLinks(organizationId);
}

export async function takeTopicWorkStep(organizationId: string) {
  "use step";
  return takeTopicWork(organizationId);
}

export async function organizeTopicsStep(input: Parameters<typeof organizeTopics>[0]) {
  "use step";
  return collectCourseContentTags(() => organizeTopics(input));
}

export async function takeProductsStep(organizationId: string) {
  "use step";
  return takeProducts(organizationId);
}

export async function findProductWorkStep(productId: string) {
  "use step";
  return findProductWork(productId);
}

export async function describeProductWordsStep(input: Parameters<typeof describeProductWords>[0]) {
  "use step";
  return collectCourseContentTags(() => describeProductWords(input));
}

export async function translateProductWordsStep(
  input: Parameters<typeof translateProductWords>[0],
) {
  "use step";
  return collectCourseContentTags(() => translateProductWords(input));
}

export async function settleProductStep(input: Parameters<typeof settleProduct>[0]) {
  "use step";
  return settleProduct(input);
}

export async function takePicturesStep(organizationId: string) {
  "use step";
  return takePictures(organizationId);
}

export async function describePicturesStep(input: Parameters<typeof describePictures>[0]) {
  "use step";
  return describePictures(input);
}
