import { join } from "node:path";
import { writeKitSources, writeSheetSources } from "@zoonk/ui/sheet-sources";

const source = join(import.meta.dirname, "src");
const full = join(source, "app/utilities.css");
const sheet = join(source, "app/public-site.css");
const siteSheetList = join(source, "app/public-site.sources.css");

/** What the build writes: the shared files this app draws, and those of them a public page draws. */
export const sheetLists = [join(source, "app/kit.sources.css"), siteSheetList];

/**
 * A signed-in page blocks on `utilities.css`, which scans only the shared files this app imports: whole
 * packages hold screens of our other apps. A public page blocks on `public-site.css`, with only the
 * classes those pages can draw.
 */
export function writeSiteSheetSources({ everything = false }: { everything?: boolean } = {}) {
  // First, since the site's list never holds a file the app's own sheet doesn't scan.
  writeKitSources({
    app: import.meta.dirname,
    everything,
    packages: ["learn", "learner-web", "player", "ui"],
  });

  const found = writeSheetSources({
    app: join(source, "app"),
    everything,
    full,
    scans: join(source, "app/sources.css"),
    sheet,
    to: siteSheetList,
  });

  return { ...found, full, sheet };
}
