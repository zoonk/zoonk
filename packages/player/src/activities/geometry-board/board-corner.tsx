"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { keepSvgDrag, svgPoint } from "../_components/activity-place-handle";
import { type BoardBounds, type BoardPoint, keyOffset } from "./board-geometry";
import { type BoardScale } from "./board-scale";

type Vector = { x: number; y: number };

const HIT_RADIUS = 22;
const HALO_RADIUS = 17;
const HANDLE_RADIUS = 9;

export function BoardFixedCorner({ pixel }: { pixel: Vector }) {
  return (
    <circle
      aria-hidden="true"
      className="fill-foreground stroke-background"
      cx={pixel.x}
      cy={pixel.y}
      r={HANDLE_RADIUS}
      strokeWidth={2}
    />
  );
}

export function BoardCorner({
  bounds,
  descriptionId,
  disabled,
  label,
  onMoveBy,
  onMoveTo,
  pixel,
  point,
  scale,
  step,
  valueText,
}: {
  bounds: BoardBounds;
  descriptionId: string;
  disabled: boolean;
  label: string;
  onMoveBy: (offset: Vector) => void;
  onMoveTo: (point: Vector) => void;
  pixel: Vector;
  point: BoardPoint;
  scale: BoardScale;
  step: number;
  valueText: string;
}) {
  const t = useExtracted();
  const isVertical = point.track === "vertical";

  function handleKeyDown(event: React.KeyboardEvent<SVGGElement>) {
    const offset = disabled ? null : keyOffset({ key: event.key, step, track: point.track });

    if (offset) {
      event.preventDefault();
      event.stopPropagation();
      onMoveBy(offset);
    }
  }

  function handlePointer(event: React.PointerEvent<SVGGElement>) {
    const position = svgPoint(event);

    if (position) {
      onMoveTo(scale.toData(position));
    }
  }

  return (
    <g
      aria-describedby={descriptionId}
      aria-disabled={disabled || undefined}
      aria-label={label}
      aria-orientation={isVertical ? "vertical" : "horizontal"}
      aria-roledescription={t("movable corner")}
      aria-valuemax={isVertical ? bounds.maxY : bounds.maxX}
      aria-valuemin={isVertical ? bounds.minY : bounds.minX}
      aria-valuenow={isVertical ? point.y : point.x}
      aria-valuetext={valueText}
      className={cn(
        "group/corner outline-none",
        disabled ? "cursor-default" : "cursor-grab touch-none active:cursor-grabbing",
      )}
      onKeyDown={handleKeyDown}
      // oxlint-disable-next-line zoonk/held-press-control -- The slider captures the live pointer to drag. A replayed click cannot capture it.
      onPointerDown={(event) => {
        if (!disabled) {
          event.currentTarget.setPointerCapture(event.pointerId);
          handlePointer(event);
        }
      }}
      onPointerMove={(event) => {
        if (!disabled && event.currentTarget.hasPointerCapture(event.pointerId)) {
          handlePointer(event);
        }
      }}
      ref={disabled ? undefined : keepSvgDrag}
      role="slider"
      tabIndex={disabled ? -1 : 0}
    >
      <circle className="fill-transparent" cx={pixel.x} cy={pixel.y} r={HIT_RADIUS} />
      <circle
        className={cn("fill-foreground/10 motion-safe:transition-opacity", disabled && "opacity-0")}
        cx={pixel.x}
        cy={pixel.y}
        r={HIT_RADIUS}
      />
      <circle
        className="stroke-ring fill-none opacity-0 group-focus-visible/corner:opacity-100"
        cx={pixel.x}
        cy={pixel.y}
        r={HALO_RADIUS}
        strokeWidth={3}
      />
      <circle
        className="fill-foreground stroke-background"
        cx={pixel.x}
        cy={pixel.y}
        r={HANDLE_RADIUS}
        strokeWidth={2.5}
      />
    </g>
  );
}
