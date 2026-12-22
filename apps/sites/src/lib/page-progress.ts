import "server-only";
import { type LiveSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";

/** What a page being made has so far, in one word a waiting browser compares with what it shows. */
export async function getPageProgress(site: LiveSite): Promise<string> {
  const page =
    site.state === "ready"
      ? await getSitePage({ language: await getAppLocale(), organizationId: site.organizationId })
      : null;

  return [site.state, site.siteRead && "read", page?.piece && "piece"].filter(Boolean).join("-");
}
