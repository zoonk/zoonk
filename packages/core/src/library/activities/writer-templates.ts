import { SIMULATION_TEMPLATE } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { z } from "zod";
import { describeSimulationTemplate } from "../simulations/written-simulation";
import { activityTemplates, getActivityTemplate, isExploreTemplate } from "./activity-templates";
import { type ActivityFamily, type ActivityTemplate } from "./define-activity-template";

function describeRules(template: ActivityTemplate): string {
  return [
    template.description,
    "For every result label or authored key, give one exact teaching sentence in basis, in field order. Teaching can come anywhere in this lesson. Rule boards use each rule’s basis instead. Programs are proved by their runs.",
    `Check kinds this template supports: ${template.checks.join(", ")}.`,
    template.choicesNeedValues(null) && "Every choice option needs the `value` it stands for.",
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
    if (id === SIMULATION_TEMPLATE) {
      return [describeSimulationTemplate()];
    }

    const template = getActivityTemplate(id);

    if (!template) {
      return [];
    }

    const schema = z.toJSONSchema(template.writtenContent, { io: "input", unrepresentable: "any" });
    return [{ description: describeRules(template), id, schema: JSON.stringify(schema) }];
  });
}

export function listPlannerTemplates(): {
  description: string;
  explore: boolean;
  family: ActivityFamily;
  id: string;
}[] {
  return [
    ...activityTemplates.map((template) => ({
      description: template.description,
      explore: isExploreTemplate(template.id),
      family: template.family,
      id: template.id,
    })),
    {
      description:
        "Decisions over turns: the learner moves turn by turn (buy now or wait, pay at once or in instalments that keep running, when to set money aside, which step comes first) and code runs what each move does to quantities such as money, time or energy, month by month, until the run ends well or in the loss the lesson teaches. For every decision whose consequence builds across several turns or months, the way a budget meets an instalment months later; a `formulaModel` shows one total and can't show the month it bites. Also for a pick among moves in something to see (a lamp on a gas, a force on a cart, a circuit's switch): it draws the case from its state, so the learner watches what the move does.",
      explore: false,
      family: "decide" as const,
      id: SIMULATION_TEMPLATE,
    },
  ];
}
