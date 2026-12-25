import { createSiteSheet } from "@zoonk/ui/sheet-sources";

/** A public page blocks on `public-site.css`, which generates only the classes those pages can draw. */
export const { siteSheetList, writeSiteSheetSources } = createSiteSheet({
  app: import.meta.dirname,
  at: "app/public-site",
});
