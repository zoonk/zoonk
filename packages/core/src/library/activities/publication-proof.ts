import {
  type ActivityStepContent,
  type ExploreActivityContent,
  getActivityTemplate,
} from "./activity-templates";
import { type ActivityCheckTarget, type ActivityIssue } from "./define-activity-template";
import { modelProof } from "./templates/_utils/model-proof";
import { duplicateIssues, isClose, issue } from "./templates/_utils/template-helpers";
import { acceptsSlots } from "./templates/slots";

type Instrument = ActivityStepContent | ExploreActivityContent;

function keyLabels(content: Instrument): string[][] {
  if (content.template === "timeline") {
    return [content.fields.events.map((event) => event.label)];
  }

  if (content.template === "categorize") {
    return [
      content.fields.groups.map((group) => group.label),
      content.fields.items.map((item) => item.text),
    ];
  }

  if (content.template === "processOrder" || content.template === "findError") {
    return [content.fields.steps.map((step) => step.text)];
  }

  if (content.template === "causeEffectChain") {
    return [content.fields.nodes.map((node) => node.label)];
  }

  if (content.template === "dialogueSimulator") {
    return [content.fields.replies.map((reply) => reply.text)];
  }

  if (content.template === "patternTable") {
    return [content.fields.rows.map((row) => row.label)];
  }

  if (content.template === "matchPairs") {
    return [
      content.fields.pairs.map((pair) => pair.left),
      content.fields.pairs.map((pair) => pair.right),
    ];
  }

  if (content.template === "codeTracer") {
    return content.fields.pauses.map((pause) => pause.options.map((option) => option.text));
  }

  return [];
}

function investigate(content: Instrument) {
  const groups = keyLabels(content);

  if ("check" in content && content.check.kind === "choice") {
    groups.push(content.check.options.map((option) => option.text));
  }

  return groups.flatMap((labels) =>
    duplicateIssues(
      labels.map((label) => label.trim().replaceAll(/\s+/gu, " ")),
      "fields",
      "Indistinguishable option",
    ),
  );
}

function otherModelIssues(content: Instrument, target?: ActivityCheckTarget) {
  if (!target || content.template === "formulaModel" || content.template === "ruleBoard") {
    return [];
  }

  const names = Object.keys(target.inputs);

  if (content.template === "unitCircle" && names.every((name) => name === "angle")) {
    const template = getActivityTemplate(content.template);
    const start = template?.computeValue(content.fields, { ...target, inputs: {} });
    const result = template?.computeValue(content.fields, target);

    if (
      names.length > 0 &&
      typeof start === "number" &&
      typeof result === "number" &&
      isClose(start, result)
    ) {
      return [
        issue("answerMismatch", "check.inputs", "Choose an angle that changes the displayed value"),
      ];
    }

    return [];
  }

  if (
    content.template === "randomSimulation" &&
    content.fields.mode === "sampling" &&
    target.output === "standardError" &&
    names.every((name) => name === "sampleSize")
  ) {
    return [];
  }

  return names.length > 0
    ? [issue("inconsistentFields", "check.inputs", "Only use inputs the model reads")]
    : [];
}

function boardPredictions(content: Instrument, target?: ActivityCheckTarget) {
  const template = getActivityTemplate(content.template);
  const check = "check" in content ? content.check : null;

  if (!template) {
    return [];
  }

  if (content.template === "ruleBoard" && check?.kind === "choice") {
    const options = check.options.map((option) => option.value);

    const initial = Object.fromEntries(content.fields.facts.map((fact) => [fact.id, fact.initial]));

    if (
      options.length !== 2 ||
      !options.includes(1) ||
      !options.includes(0) ||
      (target &&
        template.computeValue(content.fields, target) ===
          template.computeValue(content.fields, { inputs: initial, output: null }))
    ) {
      return [issue("answerMismatch", "check", "Use 0 and 1 and change whether the rule applies")];
    }
  }

  return [];
}

export function familyIssues(content: Instrument): ActivityIssue[] {
  const template = getActivityTemplate(content.template);
  const check = "check" in content ? content.check : null;
  const inputs = check && check.kind !== "interaction" ? (check.inputs ?? []) : [];

  if (!template) {
    return [];
  }

  switch (template.family) {
    case "model": {
      const target =
        check && check.kind !== "interaction"
          ? {
              inputs: Object.fromEntries(inputs.map(({ name, value }) => [name, value])),
              output: check.output ?? null,
            }
          : undefined;

      return [
        ...boardPredictions(content, target),
        ...otherModelIssues(content, target),
        ...duplicateIssues(
          inputs.map((input) => input.name),
          "check.inputs",
          "Input",
        ),
        ...(content.template === "formulaModel" ? modelProof(content.fields, target) : []),
      ];
    }
    case "make":
      if (
        content.template === "slots" &&
        check &&
        acceptsSlots(
          content.fields,
          content.fields.slots.map((slot) => slot.initial ?? ""),
        )
      ) {
        return [issue("missingInteraction", "fields.slots", "The starting answer already passes")];
      }

      return check?.kind === "interaction" && !template.computeExpected(content.fields)
        ? [issue("answerMismatch", "fields", "No valid reference construction")]
        : [];

    case "investigate":
      return investigate(content);
    case "decide":
      return [
        issue("checkNotAllowed", "template", "Use a simulation step for decisions across turns"),
      ];
    default:
      return template.family satisfies never;
  }
}

function basisCount(content: Instrument) {
  if (
    content.template === "codeRunner" ||
    content.template === "codeTracer" ||
    content.template === "sqlPlayground"
  ) {
    return 0;
  }

  if (content.template === "formulaModel") {
    return content.fields.outputs.length;
  }

  if (content.template === "categorize") {
    return content.fields.items.length;
  }

  if (content.template === "matchPairs") {
    return content.fields.pairs.length;
  }

  if (content.template === "labeledDiagram") {
    return content.fields.parts.length;
  }

  if (content.template === "processOrder") {
    return content.fields.steps.length;
  }

  if (content.template === "patternTable") {
    return content.fields.rows.filter((row) => row.blank).length;
  }

  if (content.template === "timeline") {
    return content.fields.events.length;
  }

  if (content.template === "causeEffectChain") {
    return content.fields.links.length;
  }

  if (content.template === "sourceComparison") {
    return content.fields.sources.flatMap((source) =>
      source.passages.filter((passage) => passage.isTarget),
    ).length;
  }

  return 1;
}

export function basisProblem(content: Instrument, teaching: readonly string[]) {
  const quotes =
    content.template === "ruleBoard"
      ? content.fields.rules.map((rule) => rule.basis)
      : (content.basis ?? []);

  const count =
    content.template === "ruleBoard" ? content.fields.rules.length : basisCount(content);

  if (quotes.length < count) {
    return `Give an exact basis quote for each of the ${count} results or keys in field order.`;
  }

  const missing = quotes.find(
    (quote) => !quote.trim() || !teaching.some((text) => text.includes(quote)),
  );

  return missing === undefined
    ? null
    : `The lesson does not teach the quoted basis "${missing}". Copy its sentence exactly.`;
}
