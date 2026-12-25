import { z } from "zod";
import { beforeAfterTemplate } from "./templates/any-subject";
import { balanceTemplate } from "./templates/balance";
import { combinationGridTemplate } from "./templates/combination-grid";
import { codeRunnerTemplate, codeTracerTemplate } from "./templates/computing";
import { formulaModelTemplate } from "./templates/formula-model";
import { geometryBoardTemplate, unitCircleTemplate } from "./templates/geometry";
import { causeEffectChainTemplate, timelineTemplate } from "./templates/history-society";
import { labeledDiagramTemplate } from "./templates/labeled-diagram";
import { lineCrossingTemplate } from "./templates/line-crossing";
import { mapExplorerTemplate } from "./templates/map-explorer";
import { keyboardFretboardTemplate, notationPlayerTemplate } from "./templates/music";
import { areaModelTemplate, numberLineTemplate } from "./templates/numbers-algebra";
import { patternTesterTemplate } from "./templates/pattern-tester";
import { playTemplate } from "./templates/play";
import { chartReaderTemplate, distributionExplorerTemplate } from "./templates/probability-data";
import { randomSimulationTemplate } from "./templates/random-simulation";
import { moleculeBuilderTemplate, processOrderTemplate } from "./templates/science";
import { sqlPlaygroundTemplate } from "./templates/sql-playground";

/** What a prompt can write, which is every one except a tune to play. */
export const writtenExploreActivitySchema = z.discriminatedUnion("template", [
  formulaModelTemplate.explore,
  numberLineTemplate.explore,
  areaModelTemplate.explore,
  balanceTemplate.explore,
  geometryBoardTemplate.explore,
  unitCircleTemplate.explore,
  randomSimulationTemplate.explore,
  distributionExplorerTemplate.explore,
  chartReaderTemplate.explore,
  labeledDiagramTemplate.explore,
  processOrderTemplate.explore,
  moleculeBuilderTemplate.explore,
  combinationGridTemplate.explore,
  lineCrossingTemplate.explore,
  codeRunnerTemplate.explore,
  codeTracerTemplate.explore,
  sqlPlaygroundTemplate.explore,
  patternTesterTemplate.explore,
  timelineTemplate.explore,
  mapExplorerTemplate.explore,
  causeEffectChainTemplate.explore,
  keyboardFretboardTemplate.explore,
  notationPlayerTemplate.explore,
  beforeAfterTemplate.explore,
]);

export const exploreActivitySchema = z.discriminatedUnion("template", [
  ...writtenExploreActivitySchema.options,
  playTemplate.explore,
]);
