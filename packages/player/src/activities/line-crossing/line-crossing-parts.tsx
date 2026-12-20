"use client";

import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { useExtracted } from "next-intl";
import { ActivityTextAlternative } from "../_components/activity-canvas";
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
        return t("{line} hasn’t moved.", { line: line.label });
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

function ChangeReading({ change, label }: { change: Change; label: string }) {
  const changeWords = useChangeWords();
  const Arrow = Y_ARROWS[change];
  const words = changeWords(label);

  return (
    <span className="flex items-center gap-1.5">
      <Arrow className="size-4 shrink-0" />
      <span className="grid *:col-start-1 *:row-start-1">
        {[words.down, words.up].map((text) => (
          <span
            className="invisible before:content-[attr(data-label)]"
            data-label={text}
            key={text}
          />
        ))}
        <span>{words[change]}</span>
      </span>
    </span>
  );
}

/** Holds its room before a line moves, so nothing shifts on the first drag or at the check. Each reading is as wide as its widest move, so a later move doesn't rewrap it. */
export function LineCrossingChanges({
  fields,
  moved,
  xChange,
  yChange,
}: {
  fields: Fields;
  moved: boolean;
  xChange: Change;
  yChange: Change;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium", !moved && "invisible")}
    >
      <ChangeReading change={moved ? yChange : "up"} label={fields.yLabel} />
      <ChangeReading change={moved ? xChange : "up"} label={fields.xLabel} />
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
