import { createAppSheets } from "@zoonk/ui/sheet-sources";

/** Not what an exam, a plan or a memory card draws with, which only Main has. */
export const writeSiteSheetSources = createAppSheets({
  app: import.meta.dirname,
  packages: ["editor", "learn", "learner-web", "player", "review", "ui"],
});
