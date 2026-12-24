import "server-only";
import { getAcademy } from "@zoonk/core/brands/academy/get-academy";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getMainLanguage, getSiteLanguages, hasAcademy } from "./site";

/** What a page being made has so far, in one word a waiting browser compares with what it shows. */
export async function getPageProgress({
  language,
  site,
}: {
  language: string;
  site: LiveSite;
}): Promise<string> {
  const written = getSiteLanguages(site).find((offered) => offered === language);

  const academy = hasAcademy(site)
    ? await getAcademy({
        language: written ?? getMainLanguage(site),
        organizationId: site.organizationId,
      })
    : null;

  const courses = academy && [
    academy.courses.length,
    academy.courses.filter(({ imageUrl }) => imageUrl).length,
    academy.writing.isWriting ? "writing" : "written",
  ];

  return [site.state, ...(courses ?? [])].join("-");
}
