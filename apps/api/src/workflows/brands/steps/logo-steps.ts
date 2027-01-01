import { listOwedLogos, saveBrandLogo } from "@zoonk/core/brands/logo/save-brand-logo";
import { saveWebsiteLook } from "@zoonk/core/brands/look/save-website-look";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";

export async function listOwedLogosStep() {
  "use step";
  return listOwedLogos();
}

export async function saveBrandLogoStep(organizationId: string) {
  "use step";
  return collectCourseContentTags(() => saveBrandLogo(organizationId));
}

export async function saveWebsiteLookStep(organizationId: string) {
  "use step";
  return collectCourseContentTags(() => saveWebsiteLook(organizationId));
}
