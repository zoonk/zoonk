"use client";

import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { niceTicks } from "@zoonk/utils/plot-scale";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { ActivityCanvas, ActivityCanvasLabel } from "../_components/activity-canvas";
import { ActivityFormulaChart } from "../_components/activity-formula-chart";
import { ActivityModelSliders } from "../_components/activity-model-sliders";
import { ActivityOutputReadouts } from "../_components/activity-output-readouts";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { type ModelValues } from "../_utils/formula-model";
import { tickLabels } from "../_utils/plot-ticks";
import { type ActivityRendererProps } from "../activity-renderer";
import { FormulaModelDescription } from "./formula-model-description";
import { FormulaModelEvents, FormulaModelLegend } from "./formula-model-events";
import {
  type Output,
  changeFormat,
  decidedSlider,
  modelOutputFormat,
  modelView,
  startingModel,
  useModelReadouts,
} from "./formula-model-view";
import { ModelShapes } from "./model-shapes";

type FormulaModelProps = ActivityRendererProps<"formulaModel">;
type Content = FormulaModelProps["content"];
type Fields = Content["fields"];

const THUMB_RADIUS = 14;

function chartedOutput({ check, fields }: Content): Output | undefined {
  const asked = check.kind === "interaction" ? undefined : check.output;
  const id = asked ?? fields.plot?.y;

  return fields.outputs.find((output) => output.id === id) ?? fields.outputs[0];
}

function chartAxis(fields: Fields) {
  return (
    fields.variables.find((variable) => variable.name === fields.plot?.x) ?? fields.variables[0]
  );
}

function expectedPoint({
  axis,
  content,
  expected,
  formatOutput,
}: {
  axis: Fields["variables"][number];
  content: Content;
  expected: FormulaModelProps["expected"];
  formatOutput: (value: number) => string;
}) {
  const { check } = content;

  if (check.kind !== "numeric" || expected?.kind !== "numeric") {
    return null;
  }

  const input = check.inputs?.findLast((item) => item.name === axis.name);

  return { label: formatOutput(expected.value), x: input?.value ?? axis.initial, y: check.answer };
}

/** The slider the chart draws along, whose range the chart's axis shows; none when shapes draw the model. */
function chartedSlider({
  axis,
  axisLabels,
  fields,
}: {
  axis: Fields["variables"][number];
  axisLabels: { left: number; right: number };
  fields: Fields;
}) {
  return fields.shapes
    ? undefined
    : { left: axisLabels.left, name: axis.name, right: axisLabels.right };
}

export function FormulaModelActivity(props: FormulaModelProps) {
  const charted = chartedOutput(props.content);
  const axis = chartAxis(props.content.fields);

  return charted && axis ? <FormulaModelBoard {...props} axis={axis} charted={charted} /> : null;
}

/** A decision made through the model shows only its drawing or chart: the options are its control. */
function shownParts({
  axis,
  charted,
  decided,
  fields,
}: {
  axis: Fields["variables"][number];
  charted: Output;
  decided: string | null;
  fields: Fields;
}) {
  const readsOut = !fields.shapes || fields.outputs.length > 1 || charted.formula !== axis.name;

  return {
    controls: decided === null,
    events: decided === null && (fields.events?.length ?? 0) > 0,
    readouts: decided === null && readsOut,
  };
}

/** On a decision made through the model, the drawing shows the picked option's value. */
function decidedValues({
  answer,
  content,
  decided,
  sliders,
}: Pick<FormulaModelProps, "answer" | "content"> & { decided: string; sliders: ModelValues }) {
  const picked =
    answer?.kind === "choice" && content.check.kind === "choice"
      ? content.check.options.find((option) => option.id === answer.optionId)?.value
      : undefined;

  return picked === undefined ? sliders : { ...sliders, [decided]: picked };
}

function FormulaModelBoard({
  answer,
  axis,
  charted,
  content,
  expected,
  labelId,
  onAnswerChange,
  phase,
}: FormulaModelProps & { axis: Fields["variables"][number]; charted: Output }) {
  const t = useExtracted();
  const formatter = useFormatter();
  const format = useFormatNumber();
  const { check, fields } = content;
  const [model, setModel] = useState(() => startingModel({ content, phase }));
  const decided = decidedSlider(content);
  const { events } = model;

  const sliders = decided
    ? decidedValues({ answer, content, decided, sliders: model.sliders })
    : model.sliders;

  const isChecked = phase === "checked";
  const parts = shownParts({ axis, charted, decided, fields });

  const outputAt = (output: Output, at: ModelValues) =>
    computeActivityValue(content, { inputs: at, output: output.id });

  const answerFormat = modelOutputFormat({ charted, content });

  const formatOutput = (output: Output, value: number | null) =>
    value === null
      ? ""
      : format(value, output.id === charted.id ? answerFormat : { unit: output.unit });

  const formatX = (value: number) => format(value, { unit: axis.unit });

  function update(nextSliders: ModelValues, nextEvents: ModelValues) {
    setModel({ events: nextEvents, sliders: nextSliders });

    if (check.kind === "numeric") {
      const inputs = { ...nextSliders, ...nextEvents };
      const value = computeActivityValue(content, { inputs, output: check.output });
      onAnswerChange(value === null ? null : { kind: "numeric", value });
    }
  }

  const view = modelView({ axis, charted, content, events, outputAt, sliders });

  const activeLabels = formatter.list(view.activeLabels, { type: "conjunction" });
  const ticks = niceTicks(view.yDomain, 3);

  const labels = tickLabels({
    format: (value, isShort) => format(value, { compact: isShort, unit: charted.unit }),
    ticks,
  });

  const axisLabels = { format: labels.format, left: labels.room, right: THUMB_RADIUS, ticks };
  const readouts = useModelReadouts({ charted, formatOutput, view });
  const repeatsReadout = view.compared?.x === view.x;

  return (
    <ActivityCanvas labelId={labelId}>
      {fields.title && <ActivityCanvasLabel>{fields.title}</ActivityCanvasLabel>}

      {parts.events && fields.events && (
        <FormulaModelEvents
          disabled={isChecked}
          events={fields.events}
          onToggle={(name) => update(sliders, { ...events, [name]: events[name] === 1 ? 0 : 1 })}
          values={events}
        />
      )}

      {parts.readouts && (
        <ActivityOutputReadouts
          items={readouts.map((item) => ({ ...item, note: item.note ?? "\u00A0" }))}
        />
      )}

      {fields.shapes ? (
        <ModelShapes shapes={fields.shapes} values={{ ...sliders, ...events }} />
      ) : (
        <div className="flex flex-col gap-1">
          <ActivityFormulaChart
            baseline={
              view.baselineCurve ? { points: view.baselineCurve, y: view.chartedBefore } : null
            }
            compare={view.compared}
            current={{ points: view.current, y: view.chartedNow }}
            deltaLabel={
              view.delta && format(view.delta.amount, changeFormat(view.delta, charted.unit))
            }
            expected={
              isChecked
                ? expectedPoint({
                    axis,
                    content,
                    expected,
                    formatOutput: (value) => formatOutput(charted, value),
                  })
                : null
            }
            axisLabels={axisLabels}
            formatX={formatX}
            x={view.x}
            xDomain={[axis.min, axis.max]}
            yDomain={view.yDomain}
          />

          {view.compared && (
            <ActivityCanvasLabel
              aria-hidden="true"
              className={cn("tabular-nums", repeatsReadout && "invisible")}
            >
              {t("{output} at {input}: {value}", {
                input: formatX(view.compared.x),
                output: charted.label,
                value: formatOutput(charted, view.compared.y),
              })}
            </ActivityCanvasLabel>
          )}
        </div>
      )}

      {parts.controls && (
        <ActivityModelSliders
          baseline={view.readoutBaseline?.values}
          plot={chartedSlider({ axis, axisLabels, fields })}
          disabled={isChecked}
          onChange={(name, value) => update({ ...sliders, [name]: value }, events)}
          output={{ label: charted.label, value: formatOutput(charted, view.chartedNow) }}
          values={sliders}
          variables={fields.variables}
        />
      )}

      {view.baseline && (
        <FormulaModelLegend activeLabels={activeLabels} kind={view.baseline.kind} />
      )}

      <FormulaModelDescription
        drawing={fields.shapes?.alt}
        axis={axis.label}
        compared={
          view.compared
            ? { x: formatX(view.compared.x), y: formatOutput(charted, view.compared.y) }
            : null
        }
        events={fields.events && fields.events.length > 0 ? activeLabels : null}
        output={charted.label}
        readouts={readouts}
      />
    </ActivityCanvas>
  );
}
