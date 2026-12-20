import { getActivityRoundedAnswer } from "@zoonk/core/library/activities/activity-answers";
import { type PlotPoint } from "@zoonk/core/library/activities/expression/sample-formula";
import {
  displayDigits,
  roundForDisplay,
  useFormatNumber,
} from "@zoonk/learn/_utils/use-format-number";
import { type NumericDomain } from "@zoonk/utils/plot-scale";
import { useExtracted } from "next-intl";
import {
  type ModelValues,
  eventCombinations,
  othersMoved,
  outputCurve,
  stableDomain,
  startingValues,
} from "../_utils/formula-model";
import { type ActivityRendererProps } from "../activity-renderer";

type FormulaModelProps = ActivityRendererProps<"formulaModel">;
type Content = FormulaModelProps["content"];
type Fields = Content["fields"];
type Variable = Fields["variables"][number];
export type Output = Fields["outputs"][number];

export function modelOutputFormat({ charted, content }: { charted: Output; content: Content }) {
  const { check } = content;
  const display = getActivityRoundedAnswer(content);

  return {
    maximumFractionDigits: display?.places ?? undefined,
    unit: charted.unit ?? (check.kind === "numeric" ? check.unit : undefined),
  };
}

type Baseline = { kind: "start" | "whatIf"; values: ModelValues };

/** A difference keeps the decimals both readouts show, as in measurement arithmetic, and never fewer than its own size needs. */
type Change = { amount: number; digits: number };

type Readout = {
  before: number | null;
  change: Change | null;
  output: Output;
  value: number | null;
};

function eventsOff(fields: Fields): Record<string, number> {
  return Object.fromEntries((fields.events ?? []).map((event) => [event.name, 0]));
}

/**
 * A checked model opens at the check's inputs, where its expected point is worked out, so the point
 * sits on the drawn curve. Before Check it opens at its own starting values even with an answer,
 * since the check's inputs would read out the expected value.
 */
export function startingModel({
  content,
  phase,
  positions,
}: Pick<FormulaModelProps, "content" | "phase"> & { positions?: ModelValues }): {
  events: ModelValues;
  sliders: ModelValues;
} {
  const { check, fields } = content;
  const inputs = phase === "checked" && check.kind === "numeric" ? (check.inputs ?? []) : [];

  const given: ModelValues =
    positions ?? Object.fromEntries(inputs.map((input) => [input.name, input.value]));

  return {
    events: Object.fromEntries(
      (fields.events ?? []).map((event) => [event.name, given[event.name] ?? 0]),
    ),
    sliders: Object.fromEntries(
      fields.variables.map((variable) => [variable.name, given[variable.name] ?? variable.initial]),
    ),
  };
}

function baselineValues({
  axisName,
  events,
  fields,
  sliders,
}: {
  axisName: string;
  events: ModelValues;
  fields: Fields;
  sliders: ModelValues;
}): Baseline | null {
  if (Object.values(events).some((value) => value === 1)) {
    return { kind: "whatIf", values: { ...sliders, ...eventsOff(fields) } };
  }

  const moved = othersMoved({ except: axisName, values: sliders, variables: fields.variables });

  return moved
    ? { kind: "start", values: { ...startingValues(fields.variables), ...events } }
    : null;
}

/**
 * A reading shown at the answer's places changes by the difference of the two readings as shown,
 * at those places, so 0.2 A to 0.3 A is +0.1 A and two equal readings show no change.
 */
function shownChange({
  before,
  output,
  places,
  value,
}: {
  before: number | null;
  output: Output;
  places?: number;
  value: number | null;
}): Change | null {
  if (value === null || before === null) {
    return null;
  }

  const { unit } = output;

  if (places !== undefined) {
    const amount = roundForDisplay(
      roundForDisplay(value, unit, places) - roundForDisplay(before, unit, places),
      unit,
      places,
    );

    return amount === 0 ? null : { amount, digits: places };
  }

  const amount = roundForDisplay(value, unit) - roundForDisplay(before, unit);
  const shared = Math.min(displayDigits(value, unit), displayDigits(before, unit));

  return amount === 0 ? null : { amount, digits: Math.max(displayDigits(amount, unit), shared) };
}

export function changeFormat(change: Change, unit?: string) {
  return { maximumFractionDigits: change.digits, signed: true, unit };
}

function readoutBaselineValues({
  baseline,
  events,
  fields,
  sliders,
}: {
  baseline: Baseline | null;
  events: ModelValues;
  fields: Fields;
  sliders: ModelValues;
}): Baseline | null {
  if (baseline?.kind === "whatIf") {
    return baseline;
  }

  const moved = fields.variables.some((variable) => sliders[variable.name] !== variable.initial);

  return moved
    ? { kind: "start", values: { ...startingValues(fields.variables), ...events } }
    : null;
}

export type ModelView = {
  activeLabels: string[];
  baseline: Baseline | null;
  baselineCurve: PlotPoint[] | null;
  chartedBefore: number | null;
  chartedNow: number | null;
  compared: { x: number; y: number } | null;
  current: PlotPoint[];
  delta: Change | null;
  readoutBaseline: Baseline | null;
  readouts: Readout[];
  x: number;
  yDomain: NumericDomain;
};

export function modelView({
  axis,
  charted,
  content,
  events,
  outputAt,
  sliders,
}: {
  axis: Variable;
  charted: Output;
  content: Content;
  events: ModelValues;
  outputAt: (output: Output, at: ModelValues) => number | null;
  sliders: ModelValues;
}): ModelView {
  const { fields } = content;
  const places = getActivityRoundedAnswer(content)?.places ?? undefined;
  const placesOf = (output: Output) => (output.id === charted.id ? places : undefined);
  const now = { ...sliders, ...events };
  const x = sliders[axis.name] ?? axis.initial;
  const baseline = baselineValues({ axisName: axis.name, events, fields, sliders });

  const curveAt = (values: ModelValues) =>
    outputCurve({ formula: charted.formula, values, variable: axis });

  const baselineCurve = baseline ? curveAt(baseline.values) : null;
  const chartedNow = outputAt(charted, now);
  const chartedBefore = baseline ? outputAt(charted, { ...baseline.values, [axis.name]: x }) : null;

  const everyCurve = eventCombinations((fields.events ?? []).map((event) => event.name)).map(
    (combination) => curveAt({ ...sliders, ...combination }),
  );

  const readoutBaseline = readoutBaselineValues({ baseline, events, fields, sliders });

  const readouts = fields.outputs.map((output) => {
    const value = outputAt(output, now);
    const before = readoutBaseline ? outputAt(output, readoutBaseline.values) : null;
    const change = shownChange({ before, output, places: placesOf(output), value });
    return { before, change, output, value };
  });

  const comparedY =
    fields.compareAt === undefined
      ? null
      : outputAt(charted, { ...now, [axis.name]: fields.compareAt });

  return {
    activeLabels: (fields.events ?? [])
      .filter((event) => events[event.name] === 1)
      .map((event) => event.label),
    baseline,
    baselineCurve,
    chartedBefore,
    chartedNow,
    compared:
      fields.compareAt === undefined || comparedY === null
        ? null
        : { x: fields.compareAt, y: comparedY },
    current: curveAt(now),
    delta:
      baseline?.kind === "whatIf"
        ? shownChange({ before: chartedBefore, output: charted, places, value: chartedNow })
        : null,
    readoutBaseline,
    readouts,
    x,
    yDomain: stableDomain([...everyCurve, baselineCurve ?? []]),
  };
}

export function useModelReadouts({
  charted,
  formatOutput,
  view,
}: {
  charted: Output;
  formatOutput: (output: Output, value: number | null) => string;
  view: ModelView;
}) {
  const t = useExtracted();
  const format = useFormatNumber();

  function changeNote({ before, change, output }: Readout) {
    if (!change || output.states) {
      return null;
    }

    return view.readoutBaseline?.kind === "whatIf"
      ? t("{value} before", { value: formatOutput(output, before) })
      : t("{change} from the start", {
          change: format(change.amount, changeFormat(change, output.unit)),
        });
  }

  return view.readouts.map((readout) => ({
    id: readout.output.id,
    isPrimary: readout.output.id === charted.id,
    label: readout.output.label,
    note: changeNote(readout),
    value: formatOutput(readout.output, readout.value),
  }));
}
