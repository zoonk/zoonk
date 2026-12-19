import { z } from "zod";
import { beforeAfterTemplate } from "./templates/any-subject";
import { balanceTemplate } from "./templates/balance";
import { boardTemplate } from "./templates/board";
import { combinationGridTemplate } from "./templates/combination-grid";
import {
  codeRunnerTemplate,
  codeTracerTemplate,
  sqlPlaygroundTemplate,
} from "./templates/computing";
import { formulaModelTemplate } from "./templates/formula-model";
import { geometryBoardTemplate, unitCircleTemplate } from "./templates/geometry";
import { guessRevealTemplate } from "./templates/guess-reveal";
import {
  causeEffectChainTemplate,
  sourceComparisonTemplate,
  timelineTemplate,
} from "./templates/history-society";
import { labeledDiagramTemplate } from "./templates/labeled-diagram";
import { patternTableTemplate } from "./templates/languages";
import { lineCrossingTemplate } from "./templates/line-crossing";
import { mapExplorerTemplate } from "./templates/map-explorer";
import { markTextTemplate } from "./templates/mark-text";
import {
  keyboardFretboardTemplate,
  notationPlayerTemplate,
  rhythmTapperTemplate,
} from "./templates/music";
import {
  areaModelTemplate,
  numberLineTemplate,
  stepSolverTemplate,
} from "./templates/numbers-algebra";
import { patternTesterTemplate } from "./templates/pattern-tester";
import { chartReaderTemplate, distributionExplorerTemplate } from "./templates/probability-data";
import { randomSimulationTemplate } from "./templates/random-simulation";
import {
  argumentBuilderTemplate,
  categorizeTemplate,
  findErrorTemplate,
  matchPairsTemplate,
} from "./templates/reasoning-writing";
import { moleculeBuilderTemplate, processOrderTemplate } from "./templates/science";
import { sheetTemplate } from "./templates/sheet";
import { shortWritingTemplate } from "./templates/short-writing";

export const activityTemplates = [
  formulaModelTemplate,
  numberLineTemplate,
  areaModelTemplate,
  balanceTemplate,
  stepSolverTemplate,
  guessRevealTemplate,
  geometryBoardTemplate,
  unitCircleTemplate,
  randomSimulationTemplate,
  distributionExplorerTemplate,
  chartReaderTemplate,
  labeledDiagramTemplate,
  processOrderTemplate,
  moleculeBuilderTemplate,
  combinationGridTemplate,
  lineCrossingTemplate,
  codeRunnerTemplate,
  codeTracerTemplate,
  sqlPlaygroundTemplate,
  patternTesterTemplate,
  patternTableTemplate,
  timelineTemplate,
  mapExplorerTemplate,
  causeEffectChainTemplate,
  sourceComparisonTemplate,
  markTextTemplate,
  categorizeTemplate,
  matchPairsTemplate,
  argumentBuilderTemplate,
  findErrorTemplate,
  keyboardFretboardTemplate,
  notationPlayerTemplate,
  rhythmTapperTemplate,
  beforeAfterTemplate,
  sheetTemplate,
  shortWritingTemplate,
  boardTemplate,
] as const;

export type ActivityTemplate = (typeof activityTemplates)[number];
export type ActivityTemplateId = ActivityTemplate["id"];

function nonempty<T>([first, ...rest]: T[]): [T, ...T[]] {
  if (!first) {
    throw new Error("An activity registry needs at least one schema");
  }

  return [first, ...rest];
}

export const activityContentSchema = z.discriminatedUnion(
  "template",
  nonempty(activityTemplates.map((template) => template.content)),
);
export const activityReadingsSchema = z
  .discriminatedUnion(
    "kind",
    nonempty(
      activityTemplates
        .map((template) => template.readings)
        .filter((schema) => schema !== undefined),
    ),
  )
  .meta({ id: "ActivityReadings" });
export type ActivityReadings = z.output<typeof activityReadingsSchema>;

export type ActivityStepContent = z.infer<typeof activityContentSchema>;

export type ActivityContentFor<TId extends ActivityTemplateId> = Extract<
  ActivityStepContent,
  { template: TId }
>;

export const exploreActivitySchema = z.discriminatedUnion("template", [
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

export type ExploreActivityContent = z.infer<typeof exploreActivitySchema>;

export type ExploreTemplateId = ExploreActivityContent["template"];

const exploreTemplateIds: ReadonlySet<string> = new Set(
  exploreActivitySchema.options.map((option) => option.shape.template.value),
);

export function exploresSolved(template: string): boolean {
  return getActivityTemplate(template)?.checks.every((kind) => kind === "interaction") ?? false;
}

export function isExploreTemplate(id: string): id is ExploreTemplateId {
  return exploreTemplateIds.has(id);
}

const templatesById: ReadonlyMap<string, ActivityTemplate> = new Map(
  activityTemplates.map((template): [string, ActivityTemplate] => [template.id, template]),
);

export function getActivityTemplate(id: string): ActivityTemplate | null {
  return templatesById.get(id) ?? null;
}

export function showsActivityData(content: { fields: unknown; template: string }): boolean {
  return getActivityTemplate(content.template)?.showsData(content.fields) ?? false;
}
