"use client";

import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { ActivityCanvasLabel, ActivityReadout, AskedTotal } from "../_components/activity-canvas";
import { type BoardMeasure } from "./board-geometry";
import { fanWedges } from "./board-marks";
import { type BoardReading } from "./board-measure";
import { BOARD_TONES, cornerTone, squareTone } from "./board-tones";

const FAN_RADIUS = 44;
const FAN_WIDTH = 180;
const FAN_PADDING = 6;
const TRIANGLE_CORNERS = 3;
const QUADRILATERAL_CORNERS = 4;
const PLUS = "+";
const EQUALS = "=";
const UNKNOWN = "?";

/** A fan that waits for the check keeps its room, so the sum under it stays where it is. */
function AngleFan({ isHeld, reading }: { isHeld: boolean; reading: BoardReading }) {
  const t = useExtracted();
  const isTriangle = reading.parts.length === TRIANGLE_CORNERS;
  const center = { x: FAN_WIDTH / 2, y: FAN_RADIUS + FAN_PADDING };
  const height = isTriangle ? center.y + FAN_PADDING : center.y + FAN_RADIUS + FAN_PADDING;
  const wedges = fanWedges({ angles: reading.parts, center, radius: FAN_RADIUS });

  return (
    <div
      aria-hidden={isHeld || undefined}
      className={cn("flex flex-col gap-1", isHeld && "invisible")}
    >
      <ActivityCanvasLabel>
        {t("Tear off the corners and put them side by side")}
      </ActivityCanvasLabel>

      <div className="flex items-end gap-3">
        <svg
          aria-hidden="true"
          className="shrink-0"
          height={height}
          viewBox={`0 0 ${FAN_WIDTH} ${height}`}
          width={FAN_WIDTH}
        >
          {wedges.map((path, index) => (
            <path
              className={BOARD_TONES[cornerTone(index, wedges.length)].mark}
              d={path}
              // oxlint-disable-next-line react/no-array-index-key -- Wedges follow the corners in order and never reorder.
              key={index}
              strokeLinejoin="round"
              strokeWidth={1.5}
            />
          ))}

          {isTriangle && (
            <path
              className="stroke-foreground"
              d={`M1 ${center.y} H${FAN_WIDTH - FAN_PADDING}`}
              strokeLinecap="round"
              strokeWidth={2}
            />
          )}
        </svg>

        <ActivityCanvasLabel className="pb-1 whitespace-nowrap">
          {isTriangle ? t("a straight line") : t("a full turn")}
        </ActivityCanvasLabel>
      </div>
    </div>
  );
}

function partTone({
  index,
  measure,
  reading,
}: {
  index: number;
  measure: BoardMeasure;
  reading: BoardReading;
}) {
  if (measure === "pythagoras") {
    return BOARD_TONES[
      squareTone({ index: reading.partIndexes[index] ?? index, totalIndex: reading.totalIndex })
    ];
  }

  return measure === "angleSum"
    ? BOARD_TONES[cornerTone(index, reading.parts.length)]
    : BOARD_TONES.neutral;
}

export function BoardSummary({
  hideTotal,
  isAnswer,
  measure,
  reading,
}: {
  hideTotal: boolean;
  isAnswer: boolean;
  measure: BoardMeasure;
  reading: BoardReading;
}) {
  const t = useExtracted();
  const format = useFormatNumber();
  const unit = measure === "angleSum" ? "°" : undefined;

  const hasFan = measure === "angleSum" && reading.parts.length <= QUADRILATERAL_CORNERS;

  const total = (
    <AskedTotal
      isHidden={hideTotal}
      total={format(reading.total, { unit })}
      totalClassName={cn(
        measure === "pythagoras" && BOARD_TONES.highlight.ink,
        isAnswer && "text-success-text",
      )}
      unknown={UNKNOWN}
      unknownClassName="text-muted-foreground -my-px rounded-lg border border-dashed px-2"
    />
  );

  return (
    <div className="flex flex-col gap-3">
      {hasFan && <AngleFan isHeld={hideTotal} reading={reading} />}

      {measure === "area" ? (
        <ActivityReadout aria-hidden="true" className="flex items-baseline gap-2">
          <span className="text-muted-foreground text-base font-medium">{t("Area")}</span>
          {total}
        </ActivityReadout>
      ) : (
        <ActivityReadout aria-hidden="true" className="flex flex-wrap items-baseline gap-x-2">
          {reading.parts.map((part, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- Parts follow the corners or sides in order.
            <Fragment key={index}>
              {index > 0 && <span>{PLUS}</span>}
              <span className={partTone({ index, measure, reading }).ink}>
                {format(part, { unit })}
              </span>
            </Fragment>
          ))}
          <span>{EQUALS}</span>
          {total}
        </ActivityReadout>
      )}
    </div>
  );
}
