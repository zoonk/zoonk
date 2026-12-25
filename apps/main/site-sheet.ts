import { createSiteSheet } from "@zoonk/ui/sheet-sources";

/**
 * The public site's sheet (`public-site.css`) generates classes only from what its pages can draw,
 * so a public page doesn't block on the app's. The list is written before each build, never
 * committed. `next dev` scans all the app scans instead (`everything`), since a list written at its
 * start would miss a file a page starts importing while it runs.
 */
export const { siteSheetList, writeSiteSheetSources } = createSiteSheet({
  app: import.meta.dirname,
  at: "components/public/public-site",
});
