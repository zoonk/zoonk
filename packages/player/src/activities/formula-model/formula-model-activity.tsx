"use client";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { niceTicks } from "@zoonk/utils/plot-scale";
import { useExtracted, useFormatter } from "next-intl";
import { z } from "zod";
import { ActivityCanvas, ActivityCanvasLabel } from "../_components/activity-canvas";
import { ActivityFormulaChart } from "../_components/activity-formula-chart";
import { ActivityModelSliders } from "../_components/activity-model-sliders";
import { ActivityOutputReadouts } from "../_components/activity-output-readouts";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { type ModelValues } from "../_utils/formula-model";
import { tickLabels } from "../_utils/plot-ticks";
import { controlAnswer, controlPositions } from "../_utils/practice-controls";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { FormulaModelDescription } from "./formula-model-description";
import { FormulaModelEvents, FormulaModelLegend } from "./formula-model-events";
import {
  type Output,
  changeFormat,
  modelOutputFormat,
  modelView,
  startingModel,
  useModelReadouts,
} from "./formula-model-view";
import { ModelShapes } from "./model-shapes";

const localSchema = z.object({
  events: z.record(z.string(), z.number()),
  sliders: z.record(z.string(), z.number()),
});

type FormulaModelProps = ActivityRendererProps<"formulaModel">;
type Content = FormulaModelProps["content"];
type Fields = Content["fields"];

const THUMB_RADIUS = 14;

function chartedOutput({ check, fields }: Content): Output | undefined {
  const asked = check.kind === "interaction" || check.kind === "explore" ? undefined : check.output;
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

export function FormulaModelActivity(props: FormulaModelProps) {
  const charted = chartedOutput(props.content);
  const axis = chartAxis(props.content.fields);

  return charted && axis ? <FormulaModelBoard {...props} axis={axis} charted={charted} /> : null;
}

function FormulaModelChart({
  axis,
  axisLabels,
  charted,
  content,
  expected,
  formatOutput,
  formatX,
  isChecked,
  view,
}: {
  axis: Fields["variables"][number];
  axisLabels: React.ComponentProps<typeof ActivityFormulaChart>["axisLabels"];
  charted: Output;
  content: Content;
  expected: FormulaModelProps["expected"];
  formatOutput: (output: Output, value: number | null) => string;
  formatX: (value: number) => string;
  isChecked: boolean;
  view: ReturnType<typeof modelView>;
}) {
  const t = useExtracted();
  const format = useFormatNumber();

  return (
    <div className="flex flex-col gap-1">
      <ActivityFormulaChart
        compact={Boolean(content.practice)}
        baseline={view.baselineCurve ? { points: view.baselineCurve, y: view.chartedBefore } : null}
        compare={view.compared}
        current={{ points: view.current, y: view.chartedNow }}
        deltaLabel={view.delta && format(view.delta.amount, changeFormat(view.delta, charted.unit))}
        expected={
          isChecked && !content.practice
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

      {/* At the compared input this line would repeat the readout, so it keeps its room and says nothing. */}
      {view.compared && (
        <ActivityCanvasLabel
          aria-hidden="true"
          className={cn("tabular-nums", view.compared.x === view.x && "invisible")}
        >
          {t("{output} at {input}: {value}", {
            input: formatX(view.compared.x),
            output: charted.label,
            value: formatOutput(charted, view.compared.y),
          })}
        </ActivityCanvasLabel>
      )}
    </div>
  );
}

function FormulaModelBoard({
  answer,
  preview = false,
  axis,
  charted,
  content,
  expected,
  labelId,
  onAnswerChange,
  phase,
}: FormulaModelProps & { axis: Fields["variables"][number]; charted: Output }) {
  const formatter = useFormatter();
  const format = useFormatNumber();
  const { check, fields } = content;

  const [local, setLocal] = usePracticeState("local", localSchema, () =>
    startingModel({ content, phase }),
  );

  const model =
    content.practice && check.kind === "numeric"
      ? startingModel({ content, phase, positions: controlPositions(answer) })
      : local;

  const { events, sliders } = model;
  const isChecked = phase === "checked";

  const outputAt = (output: Output, at: ModelValues) =>
    computeActivityValue(content, { inputs: at, output: output.id });

  const answerFormat = modelOutputFormat({ charted, content });

  const formatOutput = (output: Output, value: number | null) =>
    value === null
      ? ""
      : format(value, output.id === charted.id ? answerFormat : { unit: output.unit });

  const formatX = (value: number) => format(value, { unit: axis.unit });

  function update(nextSliders: ModelValues, nextEvents: ModelValues) {
    if (content.practice && check.kind === "numeric") {
      onAnswerChange(controlAnswer({ ...nextSliders, ...nextEvents }));
      return;
    }

    setLocal({ events: nextEvents, sliders: nextSliders });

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

  return (
    <ActivityCanvas labelId={labelId}>
      {fields.title && <ActivityCanvasLabel>{fields.title}</ActivityCanvasLabel>}

      {fields.events && fields.events.length > 0 && (
        <FormulaModelEvents
          disabled={isChecked || preview}
          events={fields.events}
          onToggle={(name) => update(sliders, { ...events, [name]: events[name] === 1 ? 0 : 1 })}
          values={events}
        />
      )}

      <ActivityOutputReadouts
        items={readouts.map((item) => ({ ...item, note: item.note ?? "\u00A0" }))}
      />

      {fields.shapes ? (
        <ModelShapes shapes={fields.shapes} values={{ ...events, ...sliders }} />
      ) : (
        <FormulaModelChart
          axis={axis}
          axisLabels={axisLabels}
          charted={charted}
          content={content}
          expected={expected}
          formatOutput={formatOutput}
          formatX={formatX}
          isChecked={isChecked}
          view={view}
        />
      )}

      <ActivityModelSliders
        baseline={view.readoutBaseline?.values}
        plot={
          fields.shapes
            ? undefined
            : { left: axisLabels.left, name: axis.name, right: axisLabels.right }
        }
        disabled={isChecked || preview}
        onChange={(name, value) => update({ ...sliders, [name]: value }, events)}
        output={{ label: charted.label, value: formatOutput(charted, view.chartedNow) }}
        values={sliders}
        variables={fields.variables}
      />

      {view.baseline && (
        <FormulaModelLegend activeLabels={activeLabels} kind={view.baseline.kind} />
      )}

      <FormulaModelDescription
        axis={axis.label}
        drawing={fields.shapes?.alt}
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
