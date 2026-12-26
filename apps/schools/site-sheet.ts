import { join } from "node:path";
import { getSheetList, writeKitSources, writeSheetSources } from "@zoonk/ui/sheet-sources";

const app = join(import.meta.dirname, "src/app");
const sheet = join(app, "public-site.css");

/** What the build writes: the shared files this app draws, and those of them a public page draws. */
export const sheetLists = [join(app, "kit.sources.css"), getSheetList(sheet)];

/**
 * A signed-in page blocks on `utilities.css`, which scans only the shared files this app imports: whole
 * packages hold screens of our other apps. A public page blocks on `public-site.css`, with only the
 * classes those pages can draw.
 */
export function writeSiteSheetSources({ everything }: { everything?: boolean } = {}) {
  // First, since the site's list never holds a file the app's own sheet doesn't scan.
  writeKitSources({
    app: import.meta.dirname,
    everything,
    packages: ["learn", "learner-web", "player", "ui"],
  });

  return writeSheetSources({ app, everything, full: join(app, "utilities.css"), sheet });
}
