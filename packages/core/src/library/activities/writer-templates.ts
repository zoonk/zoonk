import { z } from "zod";
import {
  type ActivityTemplate,
  activityTemplates,
  getActivityTemplate,
  isExploreTemplate,
} from "./activity-templates";
import { WRITING_RULES } from "./writing-rules";

function describeRules(template: ActivityTemplate): string {
  return [
    template.description,
    `Screens: ${template.presentation.exercise} After a press: ${template.presentation.result}`,
    WRITING_RULES[template.id] && `Writing it: ${WRITING_RULES[template.id]}`,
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

    if (!template || template.writtenByCode) {
      return [];
    }

    const schema = z.toJSONSchema(template.writtenContent, { io: "input", unrepresentable: "any" });
    return [{ description: describeRules(template), id, schema: JSON.stringify(schema) }];
  });
}

const submissions = {
  choice: "selected option",
  explore: "unscored work and readings",
  interaction: "completed interaction",
  numeric: "one number",
};

function fieldLimits(fields: z.core.JSONSchema.JSONSchema): string[] {
  const variants = fields.oneOf ?? fields.anyOf;

  if (variants) {
    return variants
      .map((variant) => fieldLimits(variant).join(", "))
      .filter(Boolean)
      .map((limits) => `(${limits})`);
  }

  return Object.entries(fields.properties ?? {}).flatMap(([name, field]) => {
    if (typeof field !== "object") {
      return [];
    }

    const optional = fields.required?.includes(name) ? "" : "optional ";

    if (name === "excerpt" || name === "picture") {
      return [optional + name];
    }

    if (!field.minItems) {
      return [];
    }

    return [`${optional}${name} ≥${field.minItems}`];
  });
}

function plannerDescription(template: ActivityTemplate): string {
  const schema = z.toJSONSchema(template.writtenContent, { io: "input", unrepresentable: "any" });
  const fields = schema.properties?.fields;
  const limits = typeof fields === "object" ? fieldLimits(fields) : [];
  const answers = template.checks.map((kind) => submissions[kind]);

  return [
    template.description,
    `Screens: ${template.presentation.exercise}`,
    `Submit: ${answers.join(" or ")}.`,
    `After: ${template.presentation.result}`,
    schema.properties?.image && "Optional shared picture.",
    ...limits,
  ]
    .filter(Boolean)
    .join(" ")
    .replaceAll(/\s+/gu, " ");
}

export function listPlannerTemplates(): { description: string; explore: boolean; id: string }[] {
  return activityTemplates
    .filter((template) => !template.writtenByCode)
    .map((template) => ({
      description: plannerDescription(template),
      explore: isExploreTemplate(template.id),
      id: template.id,
    }));
}
