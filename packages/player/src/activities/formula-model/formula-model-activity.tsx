"use client";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { niceTicks } from "@zoonk/utils/plot-scale";
import { useExtracted, useFormatter } from "next-intl";
import { ActivityCanvas, ActivityCanvasLabel } from "../_components/activity-canvas";
import { ActivityFormulaChart } from "../_components/activity-formula-chart";
import { ActivityOutputReadouts } from "../_components/activity-output-readouts";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { type ModelValues, curvePointAt } from "../_utils/formula-model";
import { tickLabels } from "../_utils/plot-ticks";
import { type ActivityRendererProps } from "../activity-renderer";
import { ActivityModelSliders } from "./activity-model-sliders";
import { FormulaModelDescription } from "./formula-model-description";
import { FormulaModelEvents, FormulaModelLegend } from "./formula-model-events";
import {
  type Output,
  changeFormat,
  modelOutputFormat,
  modelView,
  useModelReadouts,
} from "./formula-model-view";
import { ModelAnswer, useModelControls } from "./model-controls";
import { ModelShapes } from "./model-shapes";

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

type Tone = "right" | "wrong";

/** A practice graded on the model's reading shows its verdict there; a typed answer has its own field. */
function gradedTone({
  content,
  isChecked,
  isCorrect,
  typesAnswer,
}: {
  content: Content;
  isChecked: boolean;
  isCorrect: FormulaModelProps["isCorrect"];
  typesAnswer: boolean;
}): Tone | null {
  if (!isChecked || !content.practice || content.check.kind !== "numeric" || typesAnswer) {
    return null;
  }

  if (isCorrect === null || isCorrect === undefined) {
    return null;
  }

  return isCorrect ? "right" : "wrong";
}

/** On a practice miss, the target sits where the curve the learner left reaches the graded value. */
function practiceTarget({
  content,
  formatOutput,
  tone,
  view,
}: {
  content: Content;
  formatOutput: (value: number) => string;
  tone: Tone | null;
  view: ReturnType<typeof modelView>;
}) {
  const { check } = content;

  if (tone !== "wrong" || check.kind !== "numeric") {
    return null;
  }

  const target = curvePointAt({ near: view.x, points: view.current, y: check.answer });
  return target && { ...target, label: formatOutput(check.answer) };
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
  tone,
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
  tone: Tone | null;
  view: ReturnType<typeof modelView>;
}) {
  const formatCharted = (value: number) => formatOutput(charted, value);

  function answerMark() {
    if (!isChecked) {
      return null;
    }

    return content.practice
      ? practiceTarget({ content, formatOutput: formatCharted, tone, view })
      : expectedPoint({ axis, content, expected, formatOutput: formatCharted });
  }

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
        expected={answerMark()}
        axisLabels={axisLabels}
        formatX={formatX}
        tone={tone}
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
  isCorrect,
  labelId,
  onAnswerChange,
  phase,
}: FormulaModelProps & { axis: Fields["variables"][number]; charted: Output }) {
  const formatter = useFormatter();
  const format = useFormatNumber();
  const { fields } = content;

  const { controls, enhanced, entry, events, sliders, typed, update } = useModelControls({
    answer,
    content,
    onAnswerChange,
    phase,
  });

  const isChecked = phase === "checked";
  const disabled = isChecked || preview;
  const hasEvents = Boolean(fields.events?.length);

  const tone = gradedTone({ content, isChecked, isCorrect, typesAnswer: Boolean(entry) });

  const outputAt = (output: Output, at: ModelValues) =>
    computeActivityValue(content, { inputs: at, output: output.id });

  const answerFormat = modelOutputFormat({ charted, content });

  const formatOutput = (output: Output, value: number | null) =>
    value === null
      ? ""
      : (output.states?.find((state) => state.value === value)?.label ??
        format(value, output.id === charted.id ? answerFormat : { unit: output.unit }));

  const formatX = (value: number) => format(value, { unit: axis.unit });

  const view = modelView({ axis, charted, content, events, outputAt, sliders });

  const activeLabels = formatter.list(view.activeLabels, { type: "conjunction" });
  const ticks = niceTicks(view.yDomain, 3);

  const labels = tickLabels({
    format: (value, isShort) => format(value, { compact: isShort, unit: charted.unit }),
    ticks,
  });

  const axisLabels = { format: labels.format, left: labels.room, right: THUMB_RADIUS, ticks };

  const readouts = useModelReadouts({ charted, formatOutput, view })
    .filter((item) => !entry || !item.isPrimary)
    .map((item) => ({ ...item, tone: item.isPrimary ? tone : null }));

  return (
    <ActivityCanvas labelId={labelId}>
      {fields.title && <ActivityCanvasLabel>{fields.title}</ActivityCanvasLabel>}

      {hasEvents && (
        <FormulaModelEvents
          disabled={disabled}
          events={fields.events ?? []}
          onToggle={(name) => update(sliders, { ...events, [name]: events[name] === 1 ? 0 : 1 })}
          values={events}
        />
      )}

      {readouts.length > 0 && (
        <ActivityOutputReadouts
          items={
            hasEvents
              ? readouts.map((item) => ({ ...item, note: item.note ?? "\u00A0" }))
              : readouts
          }
        />
      )}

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
          tone={tone}
          view={view}
        />
      )}

      {controls.length > 0 && (
        <ActivityModelSliders
          baseline={view.readoutBaseline?.values}
          plot={
            fields.shapes
              ? undefined
              : { left: axisLabels.left, name: axis.name, right: axisLabels.right }
          }
          disabled={disabled}
          onChange={(name, value) => update({ ...sliders, [name]: value }, events)}
          output={
            entry
              ? undefined
              : { label: charted.label, value: formatOutput(charted, view.chartedNow) }
          }
          values={sliders}
          variables={controls}
        />
      )}
      {entry && (
        <ModelAnswer
          disabled={disabled}
          variable={entry}
          value={typed}
          onChange={(value) => update(sliders, events, value)}
        />
      )}

      {!enhanced && view.baseline && (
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
        events={hasEvents ? activeLabels : null}
        output={charted.label}
        readouts={readouts}
      />
    </ActivityCanvas>
  );
}
