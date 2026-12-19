"use client";
import { isMultiple } from "@zoonk/core/library/activities/control-grid";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { NumericAnswerField } from "@zoonk/learn/questions/numeric-answer-field";
import { getUnitPosition } from "@zoonk/utils/math-answer";
import { useId } from "react";
import { z } from "zod";
import { useLessonPlayer } from "../../lesson/lesson-player-context";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { type ModelValues } from "../_utils/formula-model";
import { controlAnswer, controlPositions } from "../_utils/practice-controls";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { startingModel } from "./formula-model-view";

const localSchema = z.object({
  events: z.record(z.string(), z.number()),
  sliders: z.record(z.string(), z.number()),
});

type FormulaModelProps = ActivityRendererProps<"formulaModel">;
type Content = FormulaModelProps["content"];
type Fields = Content["fields"];

export function useModelControls({
  answer,
  content,
  phase,
  onAnswerChange,
}: Pick<FormulaModelProps, "answer" | "content" | "phase" | "onAnswerChange">) {
  const { check, fields } = content;

  const [local, setLocal] = usePracticeState("local", localSchema, () =>
    startingModel({ content, phase }),
  );

  const positions = controlPositions(answer);
  const entry = fields.variables.find(({ control }) => control === "answer");
  const typed = entry ? (positions[entry.name] ?? null) : null;

  const model =
    content.practice && check.kind === "numeric"
      ? startingModel({
          content,
          phase,
          positions: entry ? { ...positions, [entry.name]: entry.initial } : positions,
        })
      : local;

  const { events, sliders } = model;

  function update(
    nextSliders: ModelValues,
    nextEvents: ModelValues,
    number: number | null = typed,
  ) {
    if (content.practice && check.kind === "numeric") {
      const inputs = { ...nextSliders, ...nextEvents };

      if (entry && number === null) {
        const { [entry.name]: _omitted, ...partial } = inputs;
        onAnswerChange(controlAnswer(partial));
        return;
      }

      if (entry && number !== null) {
        inputs[entry.name] = number;
      }

      onAnswerChange(controlAnswer(inputs));
      return;
    }

    setLocal({ events: nextEvents, sliders: nextSliders });

    if (check.kind === "numeric") {
      const inputs = { ...nextSliders, ...nextEvents };
      const value = computeActivityValue(content, { inputs, output: check.output });
      onAnswerChange(value === null ? null : { kind: "numeric", value });
    }
  }

  const controls = fields.variables.filter(({ control }) => control !== "answer");

  const enhanced =
    fields.variables.some(({ control, choices }) => control || choices) ||
    fields.outputs.some(({ states }) => states);

  return { controls, enhanced, entry, events, sliders, typed, update };
}

export function ModelAnswer({
  disabled,
  variable,
  value,
  onChange,
}: {
  disabled: boolean;
  variable: Fields["variables"][number];
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const { actions } = useLessonPlayer();
  const locale = useAppLocale();
  const id = useId();
  const { unit, min, max, step } = variable;
  const format = useFormatNumber();

  return (
    <div className="flex flex-col gap-2">
      <span id={id} className="text-sm font-medium">
        {variable.label}
      </span>
      <NumericAnswerField
        labelledBy={id}
        locked={disabled}
        onChange={onChange}
        onSubmit={actions.check}
        result={null}
        unit={unit ? { position: getUnitPosition({ language: locale, unit }), symbol: unit } : null}
        value={value}
      />
      {value !== null && (value < min || value > max || !isMultiple(value - min, step)) && (
        <span role="alert" className="text-destructive-text text-sm">
          {[format(min), format(min + step), "…", format(max)].join(", ")}
        </span>
      )}
    </div>
  );
}
