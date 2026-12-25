import { z } from "zod";
import { exploreActivitySchema } from "./explore-activity-schema";
import { withCasesInWords } from "./guide/case-in-words";
import { beforeAfterTemplate } from "./templates/any-subject";
import { balanceTemplate } from "./templates/balance";
import { boardTemplate } from "./templates/board";
import { categorizeTemplate } from "./templates/categorize";
import { combinationGridTemplate } from "./templates/combination-grid";
import { codeRunnerTemplate, codeTracerTemplate } from "./templates/computing";
import { fillTableTemplate, visibleTable } from "./templates/fill-table";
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
import { playTemplate } from "./templates/play";
import { chartReaderTemplate, distributionExplorerTemplate } from "./templates/probability-data";
import { randomSimulationTemplate } from "./templates/random-simulation";
import {
  argumentBuilderTemplate,
  findErrorTemplate,
  matchPairsTemplate,
} from "./templates/reasoning-writing";
import { drawRepotting } from "./templates/repotting";
import { sceneTemplate } from "./templates/scene";
import { moleculeBuilderTemplate, processOrderTemplate } from "./templates/science";
import { sheetTemplate } from "./templates/sheet";
import { shortWritingTemplate } from "./templates/short-writing";
import { sketchTemplate } from "./templates/sketch";
import { speakTemplate } from "./templates/speak";
import { sqlPlaygroundTemplate } from "./templates/sql-playground";

export const activityTemplates = [
  formulaModelTemplate,
  fillTableTemplate,
  sceneTemplate,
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
  sketchTemplate,
  speakTemplate,
  boardTemplate,
  playTemplate,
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
export type ActivityStepContent = z.infer<typeof activityContentSchema>;

export function privateActivity(content: ActivityStepContent) {
  return (
    content.template === "scene" ||
    content.template === "fillTable" ||
    content.template === "categorize" ||
    (content.template === "formulaModel" && Boolean(content.fields.setup))
  );
}

export function offersSolution(content: ActivityStepContent) {
  return (
    content.check.kind !== "explore" &&
    (content.template === "formulaModel" || !privateActivity(content))
  );
}

export type ActivityContentFor<TId extends ActivityTemplateId> = Extract<
  ActivityStepContent,
  { template: TId }
>;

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

export function showAssignment(
  content: ActivityStepContent,
  language: string,
): ActivityStepContent {
  if (
    content.template === "formulaModel" &&
    content.fields.setup &&
    content.check.kind === "numeric"
  ) {
    return {
      ...content,
      check: {
        answer: 0,
        explanation: " ",
        kind: "numeric",
        question: content.check.question,
        tolerance: { kind: "absolute", value: 0 },
      },
      fields: {
        ...drawRepotting(content.fields),
        outputs: [{ formula: "0", id: "position", label: " " }],
      },
    };
  }

  const hidden = { explanation: " ", kind: "interaction" as const };

  if (content.template === "fillTable") {
    const fields = visibleTable(content.fields, language);

    if (!fields) {
      throw new Error("Invalid published table");
    }

    return { ...content, check: hidden, fields };
  }

  if (content.template === "categorize") {
    const { fields } = content;
    const { items } = withCasesInWords(content, language).fields;

    return {
      ...content,
      check: hidden,
      fields: {
        ...fields,
        groups: fields.groups.map(({ id, label }) => ({ id, label, rule: " " })),
        items: items.map(({ id, text }) => ({ groupId: " ", id, text, why: " " })),
      },
    };
  }

  return content;
}
