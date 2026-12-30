import {
  findBrandLinks,
  giveUpOnLinks,
  listBrandsOwedLinks,
} from "@zoonk/core/brands/links/find-links";
import { findProductPictures } from "@zoonk/core/brands/products/find-product-pictures";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";

export async function listBrandsOwedLinksStep() {
  "use step";
  return listBrandsOwedLinks();
}

export async function findBrandLinksStep(organizationId: string) {
  "use step";
  return collectCourseContentTags(() => findBrandLinks(organizationId));
}

export async function giveUpOnLinksStep(organizationId: string) {
  "use step";
  return giveUpOnLinks(organizationId);
}

export async function findProductPicturesStep(organizationId: string) {
  "use step";
  return collectCourseContentTags(() => findProductPictures(organizationId));
}
