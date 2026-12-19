import { z } from "zod";
import {
  type ActivityTemplate,
  activityTemplates,
  getActivityTemplate,
  isExploreTemplate,
} from "./activity-templates";

function describeRules(template: ActivityTemplate): string {
  return [
    template.description,
    `Exercise: ${template.presentation.exercise} Only after answering: ${template.presentation.result}`,
    `Check kinds this template supports: ${template.checks.join(", ")}.`,
    template.choicesNeedValues(null) && "Every choice option needs the `value` it stands for.",
    template.dataInstructions ??
      (template.mayShowData &&
        (template.drawsData
          ? 'When it shows data, set `data` to `{ "table": "<id of a DATA table>", "observations": ["<cell id>", ...] }` with one cell per value it shows, in order, for real data, or to `{ "isExample": true }` for made-up numbers that name no source.'
          : 'When it shows data, set `data` to `{ "isExample": true }`: its numbers are a made-up example that names no source.')),
  ]
    .filter(Boolean)
    .join(" ");
}

export type WriterActivityTemplate = { description: string; id: string; schema: string };

export function describeActivityTemplates(ids: readonly string[]): WriterActivityTemplate[] {
  return [...new Set(ids)].flatMap((id) => {
    const template = getActivityTemplate(id);

    if (!template) {
      return [];
    }

    const schema = z.toJSONSchema(template.writtenContent, { io: "input", unrepresentable: "any" });
    return [{ description: describeRules(template), id, schema: JSON.stringify(schema) }];
  });
}

export function listPlannerTemplates(): { description: string; explore: boolean; id: string }[] {
  return activityTemplates.map((template) => ({
    description: template.description,
    explore: isExploreTemplate(template.id),
    id: template.id,
  }));
}
