import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { getMainPageUrl } from "@zoonk/utils/url";

/** Where anyone opens one of Zoonk's own courses, an exam's page included, in the course's language. */
export function getCoursePageUrl({ language, slug }: { language: string; slug: string }): string {
  return getMainPageUrl({ locale: language, path: `/b/${AI_ORG_SLUG}/c/${slug}` });
}
