import "server-only";
import { getAcademy } from "@zoonk/core/brands/academy/get-academy";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";

/** What a page being made has so far, in one word a waiting browser compares with what it shows. */
export async function getPageProgress({
  language,
  site,
}: {
  language: string;
  site: LiveSite;
}): Promise<string> {
  const academy =
    site.state === "ready"
      ? await getAcademy({ language, organizationId: site.organizationId })
      : null;

  const written = academy && [
    academy.courses.length,
    academy.courses.filter(({ imageUrl }) => imageUrl).length,
    academy.writing.isWriting ? "writing" : "written",
  ];

  return [site.state, site.siteRead && "read", ...(written ?? [])]
    .filter((part) => part !== false)
    .join("-");
}
