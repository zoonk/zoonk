"use client";

import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { placeInFrame } from "@zoonk/player/lesson/_utils/picture-place";
import "@zoonk/player/lesson/_components/product-picture.css";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId, useRef } from "react";
import { type Corner, type Point, moveArea, resizeArea } from "./areas";

/** A finger covers about this much. */
const LEAST_PIXELS = 28;
const NUDGE = 0.01;

const CORNERS: { corner: Corner; className: string }[] = [
  { className: "-top-3 -left-3 cursor-nwse-resize", corner: "topStart" },
  { className: "-top-3 -right-3 cursor-nesw-resize", corner: "topEnd" },
  { className: "-bottom-3 -left-3 cursor-nesw-resize", corner: "bottomStart" },
  { className: "-right-3 -bottom-3 cursor-nwse-resize", corner: "bottomEnd" },
];

const ARROWS: Partial<Record<string, Point>> = {
  ArrowDown: { x: 0, y: NUDGE },
  ArrowLeft: { x: -NUDGE, y: 0 },
  ArrowRight: { x: NUDGE, y: 0 },
  ArrowUp: { x: 0, y: -NUDGE },
};

type Held = { area: PictureArea; corner: Corner | null; from: Point };

const LOOKS = {
  frame: "border-2 border-white rounded-sm",
  ring: "product-ring rounded-lg after:hidden",
} as const;

/**
 * A part of a picture someone moves by its middle and sizes by its corners, with a finger, a mouse or
 * the arrows. It lies over the box that shows `frame`.
 */
export function AreaBox({
  area,
  frame,
  look,
  name,
  onChange,
  onLeave,
  onRemove,
}: {
  area: PictureArea;
  frame: PictureArea;
  look: keyof typeof LOOKS;
  name: string;
  onChange: (area: PictureArea) => void;
  /** After Escape, which lets go of the box first. */
  onLeave?: () => void;
  onRemove?: () => void;
}) {
  const t = useExtracted();
  const helpId = useId();
  const box = useRef<HTMLDivElement>(null);
  const held = useRef<Held | null>(null);

  function toShare({ x, y }: Point): Point {
    const { height = 1, width = 1 } = box.current?.parentElement?.getBoundingClientRect() ?? {};
    return { x: (x / width) * frame.width, y: (y / height) * frame.height };
  }

  function change({ by, corner, start }: { by: Point; corner: Corner | null; start: PictureArea }) {
    const least = toShare({ x: LEAST_PIXELS, y: LEAST_PIXELS });

    onChange(
      corner
        ? resizeArea({
            area: start,
            by,
            corner,
            least: { height: least.y, width: least.x },
            within: frame,
          })
        : moveArea({ area: start, by, within: frame }),
    );
  }

  const holds = (corner: Corner | null) => ({
    onLostPointerCapture: () => {
      held.current = null;
    },
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      held.current = { area, corner, from: { x: event.clientX, y: event.clientY } };
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const now = held.current;

      if (now?.corner === corner) {
        change({
          by: toShare({ x: event.clientX - now.from.x, y: event.clientY - now.from.y }),
          corner,
          start: now.area,
        });
      }
    },
  });

  return (
    <div className="absolute" ref={box} style={placeInFrame({ area, frame })}>
      <button
        aria-describedby={helpId}
        aria-label={name}
        className={cn(
          "focus-visible:ring-ring/50 absolute inset-0 cursor-move touch-none outline-none focus-visible:ring-3",
          LOOKS[look],
        )}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          const by = ARROWS[event.key];

          if (by) {
            event.preventDefault();
            change({ by, corner: event.shiftKey ? "bottomEnd" : null, start: area });
          } else if (onRemove && (event.key === "Backspace" || event.key === "Delete")) {
            event.preventDefault();
            onRemove();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.currentTarget.blur();
            onLeave?.();
          }
        }}
        type="button"
        {...holds(null)}
      />
      <span className="sr-only" id={helpId}>
        {onRemove
          ? t("Arrows move it. Shift and arrows change its size. Delete takes it off.")
          : t("Arrows move it. Shift and arrows change its size.")}
      </span>
      {CORNERS.map(({ className, corner }) => (
        <span
          aria-hidden="true"
          className={cn("absolute flex size-6 touch-none items-center justify-center", className)}
          key={corner}
          {...holds(corner)}
        >
          <span
            className={cn(
              "bg-background rounded-full border-2",
              // Around a small button on a phone, larger ones would hide it.
              look === "ring" ? "size-2.5 border-(--viz-accent)" : "border-foreground/70 size-3.5",
            )}
          />
        </span>
      ))}
    </div>
  );
}
