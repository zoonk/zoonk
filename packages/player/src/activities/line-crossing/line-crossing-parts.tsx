"use client";

import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { useExtracted } from "next-intl";
import { ActivityCanvasLabel, ActivityTextAlternative } from "../_components/activity-canvas";
import { type ActivityRendererProps } from "../activity-renderer";
import { type ShiftAxis } from "./line-crossing-model";

type Fields = ActivityRendererProps<"lineCrossing">["content"]["fields"];
type FieldLine = Fields["lines"][number];
type Change = "down" | "same" | "up";

const Y_ARROWS = { down: ArrowDown, same: Minus, up: ArrowUp } as const;

export function useChangeWords() {
  const t = useExtracted();

  // An axis's label is a name, not a sentence's subject, so each change is its label and a value.
  return (axis: string) => ({
    down: t({
      description:
        "How a chart axis's value where two lines cross changed, like “Eggs sold: down”: the value went down, not a direction to move.",
      message: "{axis}: down",
      values: { axis },
    }),
    same: t("{axis}: no change", { axis }),
    up: t({
      description:
        "How a chart axis's value where two lines cross changed, like “Eggs sold: up”: the value went up, not a direction to move.",
      message: "{axis}: up",
      values: { axis },
    }),
  });
}

export function useLineWords() {
  const t = useExtracted();

  return {
    move: (line: FieldLine) => t("Move the line {line}", { line: line.label }),
    moved: (line: FieldLine, offset: number, axis: ShiftAxis) => {
      if (offset === 0) {
        return t("{line} hasn't moved.", { line: line.label });
      }

      if (axis === "horizontal") {
        return offset > 0
          ? t("{line} moved right.", { line: line.label })
          : t("{line} moved left.", { line: line.label });
      }

      return offset > 0
        ? t("{line} moved up.", { line: line.label })
        : t("{line} moved down.", { line: line.label });
    },
  };
}

/** A hint that leaves at a check keeps its room, so the chart's source and the question stay put. */
function DragHint({ axis, isHeld }: { axis: ShiftAxis; isHeld: boolean }) {
  const t = useExtracted();

  const [drag, withKeys] =
    axis === "horizontal"
      ? [
          t("Drag a line left or right by its handle."),
          t("Drag a line left or right by its handle, or use the arrow keys."),
        ]
      : [
          t("Drag a line up or down by its handle."),
          t("Drag a line up or down by its handle, or use the arrow keys."),
        ];

  return (
    <ActivityCanvasLabel className={cn("text-sm", isHeld && "invisible")}>
      <span className="lg:pointer-fine:hidden">{drag}</span>
      <span className="hidden lg:pointer-fine:inline">{withKeys}</span>
    </ActivityCanvasLabel>
  );
}

export function LineCrossingChanges({
  axis,
  fields,
  isChecked,
  moved,
  move,
  xChange,
  yChange,
}: {
  axis: ShiftAxis;
  fields: Fields;
  isChecked: boolean;
  moved: boolean;
  move: string | null;
  xChange: Change;
  yChange: Change;
}) {
  const changeWords = useChangeWords();
  const t = useExtracted();
  const [YArrow, XArrow] = [Y_ARROWS[yChange], Y_ARROWS[xChange]];

  if (!moved) {
    return <DragHint axis={axis} isHeld={isChecked} />;
  }

  return (
    <div aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
      {move && (
        <span className="basis-full">
          <span className="text-muted-foreground mb-1 block text-xs">{t("Your answer")}</span>
          {move}
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <YArrow className="size-4 shrink-0" />
        {changeWords(fields.yLabel)[yChange]}
      </span>
      <span className="flex items-center gap-1.5">
        <XArrow className="size-4 shrink-0" />
        {changeWords(fields.xLabel)[xChange]}
      </span>
    </div>
  );
}

export function LineCrossingDescription({
  computed,
  fields,
  moves,
}: {
  computed: number | null;
  fields: Fields;
  moves: string | null;
}) {
  const t = useExtracted();
  const format = useFormatNumber();
  const [first, second] = fields.lines;
  const space = useSentenceSpace();

  return (
    <ActivityTextAlternative>
      {[
        t("A chart of two lines, {first} and {second}, with {y} against {x}.", {
          first: first?.label ?? "",
          second: second?.label ?? "",
          x: fields.xLabel,
          y: fields.yLabel,
        }),
        moves ?? t("Neither line has moved yet."),
        computed !== null && t("The new crossing is at {value}.", { value: format(computed) }),
      ]
        .filter(Boolean)
        .join(space)}
    </ActivityTextAlternative>
  );
}
