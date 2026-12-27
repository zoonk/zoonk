import { z } from "zod";
import {
  codeRunnerTemplate,
  codeTracerTemplate,
  sqlPlaygroundTemplate,
} from "./templates/computing";
import { formulaModelTemplate } from "./templates/formula-model";
import { causeEffectChainTemplate, timelineTemplate } from "./templates/history-society";
import { mapExplorerTemplate } from "./templates/map-explorer";
import { keyboardFretboardTemplate, notationPlayerTemplate } from "./templates/music";
import { patternTesterTemplate } from "./templates/pattern-tester";
import { playTemplate } from "./templates/play";
import { chartReaderTemplate } from "./templates/probability-data";
import { processOrderTemplate } from "./templates/science";

/** What a prompt can write, which is every one except a tune to play. */
export const writtenExploreActivitySchema = z.discriminatedUnion("template", [
  formulaModelTemplate.explore,
  chartReaderTemplate.explore,
  processOrderTemplate.explore,
  codeRunnerTemplate.explore,
  codeTracerTemplate.explore,
  sqlPlaygroundTemplate.explore,
  patternTesterTemplate.explore,
  timelineTemplate.explore,
  mapExplorerTemplate.explore,
  causeEffectChainTemplate.explore,
  keyboardFretboardTemplate.explore,
  notationPlayerTemplate.explore,
]);

export const exploreActivitySchema = z.discriminatedUnion("template", [
  ...writtenExploreActivitySchema.options,
  playTemplate.explore,
]);
