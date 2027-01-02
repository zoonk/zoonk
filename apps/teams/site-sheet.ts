import { createSiteSheet, writeKitSources } from "@zoonk/ui/sheet-sources";

/**
 * What a signed-in page draws with. `utilities.css` has the classes of the files this app imports
 * from them, and not of an exam, a plan or a memory card, which only Main draws.
 */
const PACKAGES = ["editor", "learn", "learner-web", "player", "review", "ui"];

/** A public page blocks on `public-site.css`, which generates only the classes those pages can draw. */
const writePublicSources = createSiteSheet({ app: import.meta.dirname, at: "app/public-site" });

export function writeSiteSheetSources({ everything = false }: { everything?: boolean } = {}) {
  writeKitSources({ app: import.meta.dirname, everything, packages: PACKAGES });

  return writePublicSources({ everything });
}
