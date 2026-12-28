import { z } from "zod";
import { exploreActivitySchema } from "./explore-activity-schema";
import {
  codeRunnerTemplate,
  codeTracerTemplate,
  sqlPlaygroundTemplate,
} from "./templates/computing";
import { formulaModelTemplate } from "./templates/formula-model";
import { timelineTemplate } from "./templates/history-society";
import { patternTableTemplate } from "./templates/languages";
import { mapExplorerTemplate } from "./templates/map-explorer";
import {
  keyboardFretboardTemplate,
  notationPlayerTemplate,
  rhythmTapperTemplate,
} from "./templates/music";
import { patternTesterTemplate } from "./templates/pattern-tester";
import { playTemplate } from "./templates/play";
import { chartReaderTemplate } from "./templates/probability-data";
import {
  categorizeTemplate,
  findErrorTemplate,
  matchPairsTemplate,
} from "./templates/reasoning-writing";
import { drawRepotting } from "./templates/repotting";
import { processOrderTemplate } from "./templates/science";
import { shortWritingTemplate } from "./templates/short-writing";
import { sketchTemplate } from "./templates/sketch";
import { speakTemplate } from "./templates/speak";

export const activityTemplates = [
  formulaModelTemplate,
  chartReaderTemplate,
  processOrderTemplate,
  codeRunnerTemplate,
  codeTracerTemplate,
  sqlPlaygroundTemplate,
  patternTesterTemplate,
  patternTableTemplate,
  timelineTemplate,
  mapExplorerTemplate,
  categorizeTemplate,
  matchPairsTemplate,
  findErrorTemplate,
  keyboardFretboardTemplate,
  notationPlayerTemplate,
  rhythmTapperTemplate,
  shortWritingTemplate,
  sketchTemplate,
  speakTemplate,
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
    (content.template === "categorize" && !content.fields.drawn) ||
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

export function showAssignment(content: ActivityStepContent): ActivityStepContent {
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

  if (content.template === "categorize" && !content.fields.drawn) {
    const { fields } = content;

    return {
      ...content,
      check: { explanation: " ", kind: "interaction" },
      fields: {
        ...fields,
        groups: fields.groups.map(({ id, label }) => ({ id, label, rule: " " })),
        items: fields.items.map(({ id, text }) => ({ groupId: " ", id, text, why: " " })),
      },
    };
  }

  return content;
}
