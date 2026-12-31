import { join } from "node:path";
import { defineAppSheets } from "@zoonk/ui/sheet-sources";

export const { lists: sheetLists, write: writeSiteSheetSources } = defineAppSheets({
  folder: import.meta.dirname,
  packages: ["learn", "learner-web", "player", "ui"],
  sheet: join(import.meta.dirname, "src/app/public-site.css"),
});
