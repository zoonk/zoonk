"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { type LinearScale } from "@zoonk/utils/plot-scale";
import { useRef } from "react";
import { type SnapRange, snapToStep, valueAfterKey } from "../_utils/snap-value";

type SvgPosition = Pick<React.PointerEvent<SVGElement>, "clientX" | "clientY" | "currentTarget">;

type Orientation = "horizontal" | "vertical";

const HIT_RADIUS = 22;
const FOCUS_RADIUS = 17;

function preventScroll(event: TouchEvent) {
  if (event.cancelable && event.touches.length === 1) {
    event.preventDefault();
  }
}

// Chromium can cancel captured pointers on SVG shapes even with touch-action: none.
export function keepSvgDrag(element: SVGElement | null) {
  if (!element) {
    return;
  }

  element.addEventListener("touchmove", preventScroll, { passive: false });
  return () => element.removeEventListener("touchmove", preventScroll);
}

export function svgPoint(event: SvgPosition): { x: number; y: number } | null {
  const svg = event.currentTarget.ownerSVGElement;
  const matrix = svg?.getScreenCTM();

  if (!matrix) {
    return null;
  }

  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return { x: point.x, y: point.y };
}

function growsDownward(orientation: Orientation, scale: LinearScale): boolean {
  return (
    orientation === "vertical" &&
    scale.range[1] > scale.range[0] === scale.domain[1] > scale.domain[0]
  );
}

function flipVerticalKey(key: string): string {
  if (key === "ArrowUp") {
    return "ArrowDown";
  }

  return key === "ArrowDown" ? "ArrowUp" : key;
}

export function usePlacePointer({
  disabled,
  onChange,
  orientation = "horizontal",
  range,
  scale,
  track = false,
  valueAt,
}: {
  disabled?: boolean;
  onChange: (value: number) => void;
  orientation?: Orientation;
  range: SnapRange;
  scale: LinearScale;
  track?: boolean;
  valueAt?: (point: { x: number; y: number }) => number;
}) {
  const start = useRef<React.Touch | null>(null);

  function place(event: SvgPosition) {
    const point = svgPoint(event);

    if (point) {
      const value = valueAt
        ? valueAt(point)
        : scale.toValue(orientation === "horizontal" ? point.x : point.y);

      onChange(snapToStep(value, range));
    }
  }

  if (disabled) {
    return {};
  }

  return {
    onPointerCancel: () => {
      start.current = null;
    },
    onPointerDown: (event: React.PointerEvent<SVGElement>) => {
      if (track && event.pointerType === "touch") {
        return;
      }

      event.currentTarget.setPointerCapture(event.pointerId);
      place(event);
    },
    onPointerMove: (event: React.PointerEvent<SVGElement>) => {
      if (track && event.pointerType === "touch") {
        return;
      }

      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        place(event);
      }
    },
    onPointerUp: (event: React.PointerEvent<SVGElement>) => {
      if (event.pointerType === "touch" && event.isPrimary && start.current) {
        start.current = null;
        place(event);
      }
    },
    onTouchMove: (event: React.TouchEvent<SVGElement>) => {
      const origin = start.current;
      const finger = event.touches[0];

      if (!origin || !finger || event.touches.length !== 1) {
        start.current = null;
        return;
      }

      const { clientX, clientY } = finger;

      if (Math.abs(clientX - origin.clientX) > Math.abs(clientY - origin.clientY)) {
        place({ clientX, clientY, currentTarget: event.currentTarget });
      }
    },
    onTouchStart: (event: React.TouchEvent<SVGElement>) => {
      start.current = track && event.touches.length === 1 ? (event.touches[0] ?? null) : null;
    },
  };
}

export function ActivityPlaceHandle({
  children,
  className,
  cx,
  cy,
  descriptionId,
  disabled,
  label,
  onChange,
  orientation = "horizontal",
  range,
  scale,
  value,
  valueAt,
  valueText,
}: {
  children: React.ReactNode;
  className?: string;
  cx: number;
  cy: number;
  descriptionId?: string;
  disabled?: boolean;
  label: string;
  onChange: (value: number) => void;
  orientation?: Orientation;
  range: SnapRange;
  scale: LinearScale;
  value: number;
  valueAt?: (point: { x: number; y: number }) => number;
  valueText: string;
}) {
  const pointer = usePlacePointer({ disabled, onChange, orientation, range, scale, valueAt });

  function handleKeyDown(event: React.KeyboardEvent<SVGGElement>) {
    const key = growsDownward(orientation, scale) ? flipVerticalKey(event.key) : event.key;
    const next = disabled ? null : valueAfterKey(key, value, range);

    if (next !== null) {
      event.preventDefault();
      event.stopPropagation();
      onChange(next);
    }
  }

  return (
    <g
      aria-describedby={descriptionId}
      aria-disabled={disabled || undefined}
      aria-label={label}
      aria-orientation={orientation}
      aria-valuemax={range.max}
      aria-valuemin={range.min}
      aria-valuenow={value}
      aria-valuetext={valueText}
      className={cn(
        "group/handle outline-none",
        disabled ? "cursor-default" : "cursor-grab touch-none active:cursor-grabbing",
        className,
      )}
      data-slot="activity-place-handle"
      onKeyDown={handleKeyDown}
      ref={disabled ? undefined : keepSvgDrag}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      {...pointer}
    >
      <circle className="fill-transparent" cx={cx} cy={cy} r={HIT_RADIUS} />
      <circle
        className="stroke-ring fill-none opacity-0 group-focus-visible/handle:opacity-100"
        cx={cx}
        cy={cy}
        r={FOCUS_RADIUS}
        strokeWidth={3}
      />
      {children}
    </g>
  );
}
