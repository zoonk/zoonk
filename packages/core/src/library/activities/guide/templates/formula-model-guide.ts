import { type ActivityContentFor, getActivityTemplate } from "../../activity-templates";
import { computeOutput } from "../../templates/_utils/formula-model";
import { type GuideTurn } from "../guide-contract";
import { type GuideBuilder, type GuideInput, finish, freeTool, inputs, tool } from "../guide-turns";

type Content = ActivityContentFor<"formulaModel">;
type Fields = Content["fields"];
type Variable = Fields["variables"][number];
type Check = Extract<Content["check"], { kind: "numeric" }>;
type Settings = Readonly<Record<string, number>>;

const CLOSE = 1e-9;

function reading({ events = [], outputs, variables }: Fields, check: Check, settings: Settings) {
  return computeOutput({
    defaultOutput: outputs[0]?.id,
    fixed: Object.fromEntries(events.map(({ name }) => [name, 0])),
    outputs,
    target: { inputs: settings, output: check.output ?? null },
    variables,
  });
}

/**
 * The stretch of a slider around its answer where the model still reads right, or null when it reads
 * right somewhere else too: a turn has one place to rest, and another would be refused.
 */
function rightStretch(fields: Fields, check: Check, variable: Variable, solution: Settings) {
  const { kind, value } = check.tolerance;
  const within = (kind === "relative" ? value * Math.abs(check.answer) : value) + CLOSE;
  const { max, min, name, step } = variable;
  const answer = solution[name] ?? variable.initial;

  const holds = (setting: number) => {
    const result = reading(fields, check, { ...solution, [name]: setting });
    return result !== null && Math.abs(result - check.answer) <= within;
  };

  const reach = (direction: -1 | 1) => {
    const steps = Math.floor(Math.abs((direction === 1 ? max : min) - answer) / step + CLOSE);

    const settings = Array.from(
      { length: steps },
      (_, index) => answer + direction * step * (index + 1),
    );

    const end = settings.findIndex((setting) => !holds(setting));

    return end === -1
      ? { edge: settings.at(-1) ?? answer, isOnly: true }
      : {
          edge: settings[end - 1] ?? answer,
          isOnly: !settings.slice(end).some((setting) => holds(setting)),
        };
  };

  const [below, above] = [reach(-1), reach(1)];

  return below.isOnly && above.isOnly
    ? { from: below.edge - step / 2, to: above.edge + step / 2 }
    : null;
}

function withSettings(expression: string, settings: Settings): string {
  return Object.entries(settings).reduce(
    (text, [name, value]) =>
      text.replaceAll(new RegExp(String.raw`\b${name}\b`, "gu"), `(${value})`),
    expression,
  );
}

/** The model with one slider left to move and the others built into its formulas. */
function withOneSlider(fields: Fields, variable: Variable, settings: Settings): Fields {
  const { compareAt, plot, ...model } = fields;

  const others = Object.fromEntries(
    Object.entries(settings).filter(([name]) => name !== variable.name),
  );

  const isAxis = variable.name === (plot?.x ?? fields.variables[0]?.name);

  return {
    ...model,
    ...(isAxis && compareAt !== undefined && { compareAt }),
    outputs: fields.outputs.map((output) => ({
      ...output,
      formula: withSettings(output.formula, others),
    })),
    ...(plot && { plot: { ...plot, x: variable.name } }),
    variables: [variable],
  };
}

/** Every slider the answer moves, one at a time. The last one brings the model to what's asked. */
function settingTurns({ content, format, words }: GuideInput<"formulaModel">, check: Check) {
  const { fields } = content;
  const solve = getActivityTemplate("formulaModel")?.controls?.solution;

  const solution = Object.fromEntries(
    (solve?.(fields, check, "reveal") ?? []).map(({ name, value }) => [name, value]),
  );

  const start = Object.fromEntries(fields.variables.map(({ initial, name }) => [name, initial]));
  const moved = fields.variables.filter(({ initial, name }) => solution[name] !== initial);

  const last = moved.at(-1);
  const right = last && rightStretch(fields, check, last, solution);

  if (!right) {
    return [];
  }

  return moved.map((variable, index): GuideTurn => {
    const isLast = index === moved.length - 1;
    const { initial, label, name, step, unit } = variable;
    const answer = solution[name] ?? initial;

    const before = {
      ...start,
      ...Object.fromEntries(
        moved.slice(0, index).map((done) => [done.name, solution[done.name] ?? 0]),
      ),
    };

    return {
      // Only a drawing with shapes keeps its other sliders in sight.
      ask: words.setTo(`${fields.shapes ? `${label}: ` : ""}${format(answer, unit)}`),
      id: `set:${name}`,
      move: {
        answer,
        control: name,
        kind: "set",
        line: isLast ? check.explanation : null,
        right: isLast ? right : { from: answer - step / 2, to: answer + step / 2 },
      },
      scene: [
        fields.shapes
          ? tool({ answer: inputs(before) })
          : tool({
              answer: inputs({ [name]: initial }),
              fields: withOneSlider(fields, variable, before),
            }),
      ],
      tell: isLast ? check.question : null,
    };
  });
}

function isPlain({ events, outputs, setup, variables }: Fields) {
  return (
    !setup &&
    !events?.length &&
    variables.every(({ choices, control }) => !choices && !control) &&
    outputs.every(({ states }) => !states)
  );
}

export const formulaModelGuide: GuideBuilder<"formulaModel"> = (input) => {
  const { content, words } = input;
  const { check, fields } = content;

  if (check.kind === "choice") {
    return { opening: [tool()], turns: [finish(content, [tool()]), freeTool(words.free)] };
  }

  const turns = check.kind === "numeric" && isPlain(fields) ? settingTurns(input, check) : [];

  return turns.length === 0
    ? { turns: [] }
    : { opening: [tool()], turns: [...turns, freeTool(words.free)] };
};
