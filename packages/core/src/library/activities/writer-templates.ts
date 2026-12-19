import { z } from "zod";
import { activityTemplates, getActivityTemplate, isExploreTemplate } from "./activity-templates";
import { type ActivityTemplate } from "./define-activity-template";
import { mapRegions } from "./map-regions";

function describeRules(template: ActivityTemplate): string {
  return [
    template.description,
    template.id === "mapExplorer" &&
      `For world-continents, use these ids: ${mapRegions("world-continents")
        .map((region) => region.id)
        .join(", ")}.`,
    `Check kinds this template supports: ${template.checks.join(", ")}.`,
    template.choicesNeedValues(null) && "Every choice option needs the `value` it stands for.",
    template.id === "mapExplorer" &&
      "To locate regions use interaction, places: [] and target: { count, ids }. Give every correct region id from MAP_REGION_IDS, even when the learner only picks one. The count is how many different regions to tap. Name the requested number in the prompt. Do not mark or name the solution in hints. Omit data for simple location. Only with confirmed DATA, add target.legend as [{ id }, ...] and data as { table, observations } in matching row order, one column. Code copies each published category or value and the unit. Never invent facts about places. For a clue map or an explanation instead, omit target and give at least two places with coordinates and reveals. Use choice for its check and mark illustrative data as an example.",
    template.id !== "mapExplorer" &&
      template.mayShowData &&
      (template.drawsData
        ? 'When it shows data, set `data` to `{ "table": "<id of a DATA table>", "observations": ["<cell id>", ...] }` with one cell per value it shows, in order, for real data, or to `{ "isExample": true }` for made-up numbers that name no source.'
        : 'When it shows data, set `data` to `{ "isExample": true }`: its numbers are a made-up example that names no source.'),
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
