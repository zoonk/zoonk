"use client";

import { useAppLocale, useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { toSentence } from "@zoonk/utils/locale";
import { useState } from "react";
import { ActivityCanvas } from "../_components/activity-canvas";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { type ActivityRendererProps } from "../activity-renderer";
import { LineCrossingChart } from "./line-crossing-chart";
import {
  type LineOffsets,
  type ShiftAxis,
  changeDirection,
  chartSlides,
  crossingPoint,
  lineShiftAnswer,
  moveLine,
  movedLine,
  restoredOffset,
  shiftAxis,
} from "./line-crossing-model";
import {
  LineCrossingAnswer,
  LineCrossingChanges,
  LineCrossingDescription,
  useChangeWords,
  useLineWords,
} from "./line-crossing-parts";

type LineCrossingProps = ActivityRendererProps<"lineCrossing">;
type Content = LineCrossingProps["content"];
type Fields = Content["fields"];
type FieldLine = Fields["lines"][number];

const NOT_MOVED: LineOffsets = {};

function realOffset(fields: Fields): number {
  const { amount, direction } = fields.shift;
  return direction === "right" || direction === "up" ? amount : -amount;
}

function realMove(fields: Fields): LineOffsets {
  return moveLine(fields.shift.line, realOffset(fields));
}

const SAME_VALUE = 1e-9;

/**
 * A number read off the chart is saved without the line that gave it. When it's the number the
 * real move gives, a reopened chart shows that move, so the picture agrees with the checked answer.
 */
function isReadAtRealMove({ check, fields }: Content, value: number): boolean {
  if (check.kind !== "numeric") {
    return false;
  }

  const point = crossingAfter(fields, realMove(fields), shiftAxis(fields.shift.direction));
  return Math.abs((check.output === "x" ? point.x : point.y) - value) < SAME_VALUE;
}

function restoredOffsets(content: Content, answer: LineCrossingProps["answer"]): LineOffsets {
  const { fields } = content;
  const [first, second] = fields.lines;

  if (answer?.kind === "numeric" && isReadAtRealMove(content, answer.value)) {
    return realMove(fields);
  }

  if (answer?.kind !== "curveShift" || !first || !second) {
    return NOT_MOVED;
  }

  const { amount, direction } = fields.shift;
  const lines = [first, second] as const;

  const { slides } = chartSlides({
    amount,
    axis: shiftAxis(direction),
    lines,
    real: realMove(fields),
  });

  const range = slides.find(({ line }) => line.id === answer.curve)?.slide.range;

  return range
    ? moveLine(answer.curve, restoredOffset({ amount, direction: answer.direction, range }))
    : NOT_MOVED;
}

function sameOffsets(first: LineOffsets, second: LineOffsets): boolean {
  const ids = new Set([...Object.keys(first), ...Object.keys(second)]);
  return [...ids].every((id) => (first[id] ?? 0) === (second[id] ?? 0));
}

function crossingAfter(fields: Fields, offsets: LineOffsets, axis: ShiftAxis) {
  const [first, second] = fields.lines.map((line) => movedLine(line, offsets[line.id] ?? 0, axis));
  return first && second ? crossingPoint(first, second) : { x: 0, y: 0 };
}

export function LineCrossingActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: LineCrossingProps) {
  const changeWords = useChangeWords();
  const lineWords = useLineWords();
  const space = useSentenceSpace();
  const locale = useAppLocale();
  const { check, fields } = content;
  const [offsets, setOffsets] = useState(() => restoredOffsets(content, answer));
  const isChecked = phase === "checked";
  const axis = shiftAxis(fields.shift.direction);
  const [first, second] = fields.lines;

  if (!first || !second) {
    return null;
  }

  const before = crossingAfter(fields, NOT_MOVED, axis);
  const after = crossingAfter(fields, offsets, axis);
  const moved = !sameOffsets(offsets, NOT_MOVED);
  const yChange = changeDirection(before.y, after.y);
  const xChange = changeDirection(before.x, after.x);
  const real = realMove(fields);
  const readsX = check.kind === "numeric" && check.output === "x";
  const showsAnswer = isChecked && !sameOffsets(offsets, real);
  const shifted = fields.lines.find((line) => line.id === fields.shift.line);

  const changes = [changeWords(fields.yLabel)[yChange], changeWords(fields.xLabel)[xChange]].map(
    (change) => toSentence(change, locale),
  );

  const movedText = (line: FieldLine) => lineWords.moved(line, offsets[line.id] ?? 0, axis);

  function handleMove(id: string, offset: number) {
    const next = moveLine(id, offset);
    setOffsets(next);

    if (check.kind === "interaction") {
      onAnswerChange(lineShiftAnswer(next, axis));
      return;
    }

    if (check.kind === "numeric") {
      const point = crossingAfter(fields, next, axis);
      onAnswerChange({ kind: "numeric", value: readsX ? point.x : point.y });
    }
  }

  return (
    <ActivityCanvas labelId={labelId}>
      <p className="text-muted-foreground text-sm leading-relaxed">
        <LessonRichText text={fields.change} />
      </p>

      <LineCrossingChart
        amount={fields.shift.amount}
        answerLine={showsAnswer && shifted ? movedLine(shifted, real[shifted.id] ?? 0, axis) : null}
        axis={axis}
        handleText={(line) => ({
          label: lineWords.move(line),
          valueText: [movedText(line), ...changes].join(space),
        })}
        isChecked={isChecked}
        lines={[first, second]}
        offsets={offsets}
        onMove={handleMove}
        real={real}
        xLabel={fields.xLabel}
        yLabel={fields.yLabel}
        units={check.kind === "numeric" ? { [readsX ? "x" : "y"]: check.unit } : {}}
      />

      <LineCrossingChanges
        axis={axis}
        fields={fields}
        isChecked={isChecked}
        moved={moved}
        xChange={xChange}
        yChange={yChange}
      />

      {showsAnswer && (
        <LineCrossingAnswer
          axis={axis}
          fields={fields}
          isInteraction={check.kind === "interaction"}
          offsets={offsets}
          realOffset={realOffset(fields)}
        />
      )}

      <LineCrossingDescription
        computed={
          isChecked && check.kind === "numeric"
            ? computeActivityValue(content, { output: readsX ? "x" : "y" })
            : null
        }
        fields={fields}
        moves={moved ? [movedText(first), movedText(second), ...changes].join(space) : null}
      />
    </ActivityCanvas>
  );
}
