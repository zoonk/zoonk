"use client";
import { getActivityRoundedAnswer } from "@zoonk/core/library/activities/activity-answers";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { z } from "zod";
import {
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { controlAnswer, controlPositions } from "../_utils/practice-controls";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { angleStep, fromDegrees, snapAngle, toDegrees } from "./unit-circle-angle";
import { UnitCircleDial } from "./unit-circle-dial";
import { UnitCircleWave, isWave } from "./unit-circle-wave";
import {
  type TrigName,
  useFormatAngle,
  useFormatTrig,
  useTrigNames,
} from "./use-unit-circle-format";

const localDegreesSchema = z.number();

type UnitCircleProps = ActivityRendererProps<"unitCircle">;
type Content = UnitCircleProps["content"];

function checkTarget(content: Content): { degrees: number; output: TrigName } | null {
  const { check, fields } = content;

  if (check.kind !== "numeric") {
    return null;
  }

  const angle = check.inputs?.find((input) => input.name === "angle")?.value ?? fields.startAngle;
  const output = fields.show.find((name) => name === check.output) ?? fields.show[0];

  return output ? { degrees: toDegrees(angle, fields.angleUnit), output } : null;
}

function valueAt(content: Content, degrees: number, output: TrigName): number | null {
  return computeActivityValue(content, {
    inputs: { angle: fromDegrees(degrees, content.fields.angleUnit) },
    output,
  });
}

const SAME_VALUE = 1e-9;

/**
 * A saved answer holds only the number the wheel gave. When it's the number the question's angle
 * gives, a reopened wheel stands at that angle, so the picture agrees with the checked answer.
 */
function answeredDegrees({
  answer,
  content,
  target,
}: {
  answer: UnitCircleProps["answer"];
  content: Content;
  target: ReturnType<typeof checkTarget>;
}): number | null {
  if (answer?.kind !== "numeric" || !target) {
    return null;
  }

  const value = valueAt(content, target.degrees, target.output);
  return value !== null && Math.abs(value - answer.value) < SAME_VALUE ? target.degrees : null;
}

export function UnitCircleActivity({
  answer,
  content,
  expected,
  labelId,
  onAnswerChange,
  phase,
}: UnitCircleProps) {
  const t = useExtracted();
  const names = useTrigNames();
  const places = content.practice && getActivityRoundedAnswer(content)?.places;
  const formatTrig = useFormatTrig(places ?? null);
  const space = useSentenceSpace();
  const { fields } = content;
  const formatAngle = useFormatAngle(fields.angleUnit);
  const target = checkTarget(content);
  const startDegrees = toDegrees(fields.startAngle, fields.angleUnit);
  const step = angleStep(target ? [startDegrees, target.degrees] : [startDegrees]);

  const [localDegrees, setLocalDegrees] = usePracticeState(
    "localDegrees",
    localDegreesSchema,
    () => answeredDegrees({ answer, content, target }) ?? snapAngle(startDegrees, step),
  );

  const degrees =
    content.practice && target
      ? toDegrees(controlPositions(answer).angle ?? fields.startAngle, fields.angleUnit)
      : localDegrees;

  const isChecked = phase === "checked";

  const values: Record<TrigName, number | null> = {
    cos: valueAt(content, degrees, "cos"),
    sin: valueAt(content, degrees, "sin"),
    tan: valueAt(content, degrees, "tan"),
  };

  const valueList = fields.show
    .map((name) => `${names[name]} = ${formatTrig(values[name])}`)
    .join(", ");

  function handleChange(next: number) {
    if (content.practice && target) {
      onAnswerChange(controlAnswer({ angle: fromDegrees(next, fields.angleUnit) }));
      return;
    }

    setLocalDegrees(next);

    if (target) {
      const value = valueAt(content, next, target.output);
      onAnswerChange(value === null ? null : { kind: "numeric", value });
    }
  }

  const expectedMark =
    isChecked && target && expected?.kind === "numeric"
      ? { degrees: target.degrees, label: formatAngle(target.degrees), value: expected.value }
      : null;

  const waves = fields.show.filter((name) => isWave(name));

  return (
    <ActivityCanvas labelId={labelId}>
      <ActivityCanvasLabel className="text-sm">
        <LessonRichText text={fields.frame} />
      </ActivityCanvasLabel>

      <UnitCircleDial
        angleLabel={formatAngle(degrees)}
        degrees={degrees}
        disabled={isChecked}
        formatValue={formatTrig}
        label={t("Point on the circle")}
        onChange={handleChange}
        show={fields.show}
        step={step}
        target={expectedMark}
        values={values}
        valueText={t({
          description:
            "[text-pair] Joins an angle and its trigonometric values for screen readers.",
          message: "{angle}. {values}",
          values: { angle: formatAngle(degrees), values: valueList },
        })}
      />

      {waves.length > 0 && (
        <UnitCircleWave degrees={degrees} formatAngle={formatAngle} show={waves} />
      )}

      <ActivityTextAlternative>
        {t(
          "A circle of radius 1 with a point at {angle}. Its height is the sine and its sideways distance from the center is the cosine: {values}.",
          { angle: formatAngle(degrees), values: valueList },
        )}
        {space}
        {expectedMark &&
          target &&
          t("The question asks about {angle}, where {name} = {value}.", {
            angle: expectedMark.label,
            name: names[target.output],
            value: formatTrig(expectedMark.value),
          })}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
