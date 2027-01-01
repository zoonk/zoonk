import { join } from "node:path";
import { writeSheetSources } from "@zoonk/ui/sheet-sources";

const source = join(import.meta.dirname, "src/app");
const full = join(source, "learner.css");
const sheet = join(source, "site.css");

/** A company's own page blocks on `site.css`, which generates only the classes that page can draw. */
export function writeSiteSheetSources({ everything = false }: { everything?: boolean } = {}) {
  const found = writeSheetSources({
    app: source,
    everything,
    full,
    scans: join(source, "sources.css"),
    sheet,
    to: join(source, "site.sources.css"),
  });

  return { ...found, full, sheet };
}
