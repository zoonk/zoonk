import { join } from "node:path";
import { writeSheetSources } from "@zoonk/ui/sheet-sources";

const source = join(import.meta.dirname, "src");
const full = join(source, "app/utilities.css");
const sheet = join(source, "components/public/public-site.css");
export const siteSheetList = join(source, "components/public/public-site.sources.css");

/**
 * The public site's sheet (`public-site.css`) generates classes only from what its pages can draw,
 * so a public page doesn't block on the app's. The list is written before each build, never
 * committed. `next dev` scans all the app scans instead (`everything`), since a list written at its
 * start would miss a file a page starts importing while it runs.
 */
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
