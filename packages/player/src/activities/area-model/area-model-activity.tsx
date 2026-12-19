"use client";

import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { z } from "zod";
import {
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityReadout,
  ActivityTextAlternative,
  AskedTotal,
  SUM_EQUALS,
  SUM_PLUS,
} from "../_components/activity-canvas";
import { ActivityPlot } from "../_components/activity-plot";
import { hidesAskedTotal } from "../_utils/hides-asked-total";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { BarModel } from "./area-model-bar";
import { cutsToParts, partsToCuts, splitStep } from "./area-model-cuts";
import { AreaGrid, type SideCuts } from "./area-model-grid";

const sidesSchema = z
  .array(
    z.object({
      cuts: z.array(z.number()),
      step: z.number().positive(),
      total: z.number().positive(),
    }),
  )
  .min(1)
  .max(2);

type AreaModelProps = ActivityRendererProps<"areaModel">;
type Fields = AreaModelProps["content"]["fields"];
type Side = { parts: number[]; total: number };

// The rows' numbers start on the card's text edge, with room for three digits before the split handle.
const GRID_PADDING = { bottom: 4, left: 44, right: 44, top: 33 };
const BAR_PADDING = { bottom: 8, left: 8, right: 8, top: 32 };
const BAR_HEIGHT = 88;
const MIN_GRID_HEIGHT = 140;
const MAX_GRID_HEIGHT = 260;

function sidesOf(fields: Fields): Side[] {
  return fields.model === "area" ? [fields.width, fields.height] : [fields.bar];
}

function initialCuts(fields: Fields): SideCuts[] {
  return sidesOf(fields).map((side) => ({
    cuts: partsToCuts(side.parts),
    step: splitStep(side.parts),
    total: side.total,
  }));
}

function gridHeight(fields: Fields) {
  return (width: number) => {
    if (fields.model !== "area") {
      return BAR_HEIGHT;
    }

    const drawn =
      ((width - GRID_PADDING.left - GRID_PADDING.right) * fields.height.total) / fields.width.total;

    return (
      Math.min(Math.max(drawn, MIN_GRID_HEIGHT), MAX_GRID_HEIGHT) +
      GRID_PADDING.top +
      GRID_PADDING.bottom
    );
  };
}

function pieces(sides: readonly { parts: number[] }[]): number[] {
  const [first, second] = sides;

  if (!first) {
    return [];
  }

  return second
    ? second.parts.flatMap((height) => first.parts.map((width) => width * height))
    : first.parts;
}

export function AreaModelActivity({ content, labelId, phase }: AreaModelProps) {
  const t = useExtracted();
  const format = useFormatNumber();
  const { check, fields } = content;
  const [sides, setSides] = usePracticeState("sides", sidesSchema, () => initialCuts(fields));
  const isChecked = phase === "checked";
  const parts = sides.map((side) => ({ parts: cutsToParts(side.cuts, side.total) }));
  const values = pieces(parts);
  const total = values.reduce((sum, value) => sum + value, 0);
  const hidesTotal = hidesAskedTotal({ check, phase });
  const unit = fields.model === "area" && fields.unit ? `${fields.unit}²` : fields.unit;

  function handleCut(sideIndex: number, cuts: number[]) {
    setSides((current) =>
      current.map((side, index) => (index === sideIndex ? { ...side, cuts } : side)),
    );
  }

  return (
    <ActivityCanvas labelId={labelId}>
      <ActivityCanvasLabel className={cn(isChecked && "invisible")}>
        {t("Move a line to split")}
      </ActivityCanvasLabel>
      <ActivityPlot
        height={gridHeight(fields)}
        padding={fields.model === "area" ? GRID_PADDING : BAR_PADDING}
        xDomain={[0, sides[0]?.total ?? 1]}
        yDomain={[sides[1]?.total ?? 1, 0]}
      >
        {fields.model === "area" ? (
          <AreaGrid disabled={isChecked} height={sides[1]} onCut={handleCut} width={sides[0]} />
        ) : (
          <BarModel bar={sides[0]} disabled={isChecked} onCut={handleCut} />
        )}
      </ActivityPlot>

      <ActivityReadout aria-hidden="true" className="flex flex-wrap items-baseline gap-x-2 text-lg">
        {values.map((value, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- Pieces follow the grid's cells in order.
          <Fragment key={index}>
            {index > 0 && <span>{SUM_PLUS}</span>}
            <span>{format(value)}</span>
          </Fragment>
        ))}
        <span>{SUM_EQUALS}</span>
        <AskedTotal isHidden={hidesTotal} total={format(total, { unit })} />
      </ActivityReadout>

      <ActivityTextAlternative>
        {t("Split into {count, plural, one {# part} other {# parts}}: {parts}.", {
          count: values.length,
          parts: values.map((value) => format(value)).join(", "),
        })}
        {!hidesTotal && " "}
        {!hidesTotal && t("Together they make {total}.", { total: format(total, { unit }) })}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
