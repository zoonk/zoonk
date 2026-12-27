import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { type ActivityExpectedAnswer } from "@zoonk/core/library/activities/activity-expected-answer";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { mapRegions } from "@zoonk/core/library/activities/map-regions";
import { findMoleculeStructure } from "@zoonk/core/library/activities/templates/_utils/molecule-structure";
import { sceneSolution } from "@zoonk/core/library/activities/templates/scene";

const PITCH_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

function patternSolution(content: ActivityStepContent): string | null {
  const { fields } = content;
  return "solution" in fields && typeof fields.solution === "string" ? fields.solution : null;
}

function interactionAnswer({
  content,
  expected,
}: {
  content: ActivityStepContent;
  expected: ActivityExpectedAnswer;
}): ActivityAnswer | null {
  switch (expected.kind) {
    case "timeline":
      return {
        kind: "timeline",
        placements: expected.targets.map(({ id, year }) => ({ id, year })),
      };
    case "assignment":
    case "curveShift":
    case "grid":
    case "links":
    case "order":
    case "output":
    case "selection":
      return expected;
    case "formula":
    case "regex": {
      const pattern = patternSolution(content);
      return pattern === null ? null : { kind: "pattern", pattern };
    }
    case "pitchClasses":
      return {
        kind: "notes",
        notes: expected.pitchClasses.map((pitch) => PITCH_NAMES[pitch] ?? "C"),
      };
    case "rhythm":
      return { kind: "rhythm", tapTimesMs: expected.tapTimesMs };
    case "rows":
      return { columns: expected.columns, kind: "rows", rows: expected.rows };
    case "molecule": {
      const built = findMoleculeStructure(expected.elements);
      return built ? { atoms: [...built.atoms], bonds: [...built.bonds], kind: "molecule" } : null;
    }
    default:
      return null;
  }
}

function missedTable({
  fields,
  right,
}: {
  fields: Extract<ActivityStepContent, { template: "fillTable" }>["fields"];
  right: Extract<ActivityAnswer, { kind: "assignment" }>;
}) {
  const sum = Object.keys(right.pairs).find((id) => !right.pairs[id]?.startsWith("p"));

  if (sum) {
    const extraCents = 5000;

    return {
      ...right,
      pairs: { ...right.pairs, [sum]: String(Number(right.pairs[sum]) + extraCents) },
    };
  }

  if ("grid" in fields) {
    return null;
  }

  const pieces = fields.source.facts.filter((fact) =>
    fields.chips.some((chip) => "fact" in chip && chip.fact === fact.id),
  );

  const spare = pieces.findIndex(
    (fact, i) => fact.value.kind === "amount" && !Object.values(right.pairs).includes(`p${i}`),
  );

  const cell = Object.keys(right.pairs).find(
    (key) => pieces[Number(right.pairs[key]?.slice(1))]?.value.kind === "amount",
  );

  if (cell && spare !== -1) {
    return { ...right, pairs: { ...right.pairs, [cell]: `p${spare}` } };
  }

  return null;
}

/** An activity's answer that the check marks right, as the preview holds it. */
export function activityAnswer(content: ActivityStepContent): ActivityAnswer | null {
  if (content.template === "scene") {
    return sceneSolution(content.fields);
  }

  const expected = getActivityExpected(content);

  if (expected?.kind === "numeric" && expected.inputs) {
    return { inputs: expected.inputs, kind: "inputs" };
  }

  return expected?.kind === "interaction"
    ? interactionAnswer({ content, expected: expected.answer })
    : expected;
}

function weakerMolecule(answer: Extract<ActivityAnswer, { kind: "molecule" }>): ActivityAnswer {
  const [bond, ...bonds] = answer.bonds;
  const weaker = bond && bond.order > 1 ? [{ ...bond, order: bond.order - 1 }] : [];
  return { ...answer, bonds: [...weaker, ...bonds] };
}

function flip(values: number[]) {
  return values.includes(0) ? values.filter((i) => i !== 0) : [...values, 0];
}

function missedScene(answer: Extract<ActivityAnswer, { kind: "scene" }>): ActivityAnswer | null {
  const first = answer.frames[0];

  if (!first) {
    return null;
  }

  const marked = flip(first.marked);
  const action = first.rejected.length > 0;

  return {
    ...answer,
    frames: answer.frames.with(0, {
      ...first,
      marked,
      none: !action && marked.length === 0,
      rejected: action ? flip(first.rejected) : [],
    }),
  };
}

function missedInteraction(
  answer: Exclude<ActivityAnswer, { kind: "played" | "scene" | "sketch" | "sketchPhoto" }>,
): ActivityAnswer | null {
  switch (answer.kind) {
    case "timeline":
      return {
        kind: "timeline",
        placements: answer.placements.map(({ id }, index) => ({
          id,
          year: answer.placements[(index + 1) % answer.placements.length]?.year ?? 1,
        })),
      };
    case "assignment": {
      const keys = Object.keys(answer.pairs);
      const values = Object.values(answer.pairs);
      const turned = [...values.slice(1), ...values.slice(0, 1)];

      return {
        kind: "assignment",
        pairs: Object.fromEntries(keys.map((key, index) => [key, turned[index] ?? ""])),
      };
    }
    case "curveShift":
      return { ...answer, direction: answer.direction === "left" ? "right" : "left" };
    case "grid": {
      const [first, ...rest] = answer.cells;
      const other = answer.cells.find((cell) => cell !== first);
      return other ? { cells: [other, ...rest], kind: "grid" } : null;
    }
    case "links":
      return { kind: "links", links: answer.links.slice(1) };
    case "notes":
      return { kind: "notes", notes: answer.notes.slice(1) };
    case "numeric":
      return { kind: "numeric", value: answer.value * 3 + 1 };
    case "order":
      return { ids: [...answer.ids.slice(1), ...answer.ids.slice(0, 1)], kind: "order" };
    case "output":
      return { kind: "revealed" };
    case "pattern":
      return { kind: "pattern", pattern: "1" };
    case "rhythm":
      return { kind: "rhythm", tapTimesMs: answer.tapTimesMs.slice(1) };
    case "rows":
      return { ...answer, rows: answer.rows.slice(1) };
    case "selection":
      return { ids: answer.ids.slice(1), kind: "selection" };
    case "molecule":
      return weakerMolecule(answer);
    case "choice":
    case "inputs":
    case "revealed":
      return null;
    default:
      return null;
  }
}

/** A template whose answer is one pick has no part to drop: its miss is another pick. */
function missedPick(content: ActivityStepContent): ActivityAnswer | null {
  if (content.template === "markText") {
    const other = content.fields.passages.find((item) => !item.target);
    const right = activityAnswer(content);

    return other && right?.kind === "selection"
      ? { ids: [other.id, ...right.ids.slice(1)], kind: "selection" }
      : null;
  }

  if (content.template === "mapExplorer" && content.fields.target) {
    const { baseMapId, target } = content.fields;
    const other = mapRegions(baseMapId).find(({ id }) => !target.ids.includes(id));
    return other ? { ids: [other.id, ...target.ids.slice(1)], kind: "selection" } : null;
  }

  if (content.template === "argumentBuilder") {
    const weak = content.fields.evidence.find((item) => !item.isStrong);
    const strong = content.fields.reasoning.find((item) => item.isStrong);

    return weak && strong ? { ids: [weak.id, strong.id], kind: "selection" } : null;
  }

  if (content.template === "codeTracer") {
    const right = activityAnswer(content);
    const taken = right?.kind === "assignment" ? right.pairs["0"] : null;
    const other = content.fields.pauses[0]?.options.find((option) => option.id !== taken);

    return right?.kind === "assignment" && other
      ? { kind: "assignment", pairs: { ...right.pairs, "0": other.id } }
      : null;
  }

  return null;
}

/** An activity's answer that the check marks wrong, as the preview's miss and the native apps' board sweeps hold it. */
export function missedActivity(content: ActivityStepContent): ActivityAnswer | null {
  if (content.check.kind === "choice") {
    const wrong = content.check.options.find((option) => !option.isCorrect);
    return wrong ? { kind: "choice", optionId: wrong.id } : null;
  }

  if (content.template === "formulaModel" && content.fields.setup) {
    return {
      inputs: content.fields.variables.map(({ initial, name }) => ({ name, value: initial })),
      kind: "inputs",
    };
  }

  const pick = missedPick(content);

  if (pick) {
    return pick;
  }

  const right = activityAnswer(content);

  if (content.template === "fillTable" && right?.kind === "assignment") {
    return missedTable({ fields: content.fields, right }) ?? missedInteraction(right);
  }

  if (right?.kind === "scene") {
    return missedScene(right);
  }

  return right && right.kind !== "played" && right.kind !== "sketch" && right.kind !== "sketchPhoto"
    ? missedInteraction(right)
    : null;
}
