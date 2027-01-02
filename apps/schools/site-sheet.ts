import { createAppSheets } from "@zoonk/ui/sheet-sources";

export const writeSiteSheetSources = createAppSheets({
  app: import.meta.dirname,
  packages: ["learn", "learner-web", "player", "ui"],
});
