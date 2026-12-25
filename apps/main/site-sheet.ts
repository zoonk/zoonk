import { join } from "node:path";
import { getSheetList, writeSheetSources } from "@zoonk/ui/sheet-sources";

const app = join(import.meta.dirname, "src/app");
const sheet = join(import.meta.dirname, "src/components/public/public-site.css");

export const siteSheetList = getSheetList(sheet);

/**
 * The public site's sheet (`public-site.css`) generates classes only from what its pages can draw,
 * so a public page doesn't block on the app's. The list is written before each build, never
 * committed.
 */
export function writeSiteSheetSources({ everything }: { everything?: boolean } = {}) {
  return writeSheetSources({ app, everything, full: join(app, "utilities.css"), sheet });
}
