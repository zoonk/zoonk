import {
  findWebsiteProducts,
  readWebsitePages,
  saveFindings,
} from "@zoonk/core/brands/websites/read-website";

export async function readWebsitePagesStep(input: Parameters<typeof readWebsitePages>[0]) {
  "use step";
  return readWebsitePages(input);
}

export async function findWebsiteProductsStep(input: Parameters<typeof findWebsiteProducts>[0]) {
  "use step";
  return findWebsiteProducts(input);
}

export async function saveFindingsStep(input: Parameters<typeof saveFindings>[0]) {
  "use step";
  return saveFindings(input);
}
