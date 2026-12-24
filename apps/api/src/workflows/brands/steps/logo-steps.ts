import { listOwedLogos, saveBrandLogo } from "@zoonk/core/brands/logo/save-brand-logo";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";

export async function listOwedLogosStep() {
  "use step";
  return listOwedLogos();
}

export async function saveBrandLogoStep(organizationId: string) {
  "use step";
  return collectCourseContentTags(() => saveBrandLogo(organizationId));
}
