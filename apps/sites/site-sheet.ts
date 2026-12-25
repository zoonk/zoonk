import { join } from "node:path";
import { getSheetList, writeSheetSources } from "@zoonk/ui/sheet-sources";

const app = join(import.meta.dirname, "src/app");
const sheet = join(app, "site.css");

export const siteSheetList = getSheetList(sheet);

/** A company's own page blocks on `site.css`, which generates only the classes that page can draw. */
export function writeSiteSheetSources({ everything }: { everything?: boolean } = {}) {
  return writeSheetSources({ app, everything, full: join(app, "learner.css"), sheet });
}
