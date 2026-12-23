import { join } from "node:path";
import { writeSheetSources } from "@zoonk/ui/sheet-sources";

const source = join(import.meta.dirname, "src");
const full = join(source, "app/utilities.css");
const sheet = join(source, "app/public-site.css");
export const siteSheetList = join(source, "app/public-site.sources.css");

/** A public page blocks on `public-site.css`, which generates only the classes those pages can draw. */
export function writeSiteSheetSources({ everything = false }: { everything?: boolean } = {}) {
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
