import { join } from "node:path";
import { defineAppSheets } from "@zoonk/ui/sheet-sources";

export const { lists: sheetLists, write: writeSiteSheetSources } = defineAppSheets({
  folder: import.meta.dirname,
  packages: ["learn", "learner-web", "player", "review", "ui"],
  sheet: join(import.meta.dirname, "src/components/public/public-site.css"),
});
