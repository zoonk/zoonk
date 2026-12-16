"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { GripVertical } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { ACTIVITY_BOX_CLASS, ACTIVITY_PRESS_CLASS } from "../_components/activity-canvas";

type PointerPoint = { clientX: number; clientY: number };

const DRAG_DISTANCE = 6;

export function TimelineTray({
  count,
  total,
  label,
  onDragEnd,
  onDragMove,
  onDragStart,
  onPlace,
}: {
  count: number;
  total: number;
  label: string;
  onDragEnd: () => void;
  onDragMove: (point: PointerPoint) => void;
  onDragStart: () => void;
  onPlace: () => void;
}) {
  const t = useExtracted();
  const hasDragged = useRef(false);
  const start = useRef<PointerPoint | null>(null);

  return (
    <div className="flex flex-col gap-2" data-slot="timeline-tray">
      <span className="sr-only">
        {t("{count} of {total} events placed", { count: String(count), total: String(total) })}
      </span>
      <p aria-hidden="true" className="text-muted-foreground text-sm">
        {t("Choose the event to place it in the middle of the timeline, or hold and drag it.")}
      </p>
      <div className="grid items-center">
        <button
          aria-label={t("Place {event} on the timeline", { event: label })}
          className={cn(
            ACTIVITY_BOX_CLASS,
            ACTIVITY_PRESS_CLASS,
            "hover:bg-accent col-start-1 row-start-1 flex w-full cursor-grab touch-none items-center gap-3 py-2 ps-3 pe-16 active:cursor-grabbing",
          )}
          onClick={() => {
            if (!hasDragged.current) {
              onPlace();
            }

            hasDragged.current = false;
          }}
          onPointerDown={(event) => {
            hasDragged.current = false;
            start.current = { clientX: event.clientX, clientY: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
            onDragStart();
          }}
          onPointerMove={(event) => {
            const from = start.current;

            if (!from || !event.currentTarget.hasPointerCapture(event.pointerId)) {
              return;
            }

            hasDragged.current ||=
              Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) >
              DRAG_DISTANCE;

            if (hasDragged.current) {
              onDragMove(event);
            }
          }}
          onPointerUp={onDragEnd}
          type="button"
        >
          <GripVertical aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
          <span className="flex-1 text-sm font-medium">{label}</span>
        </button>
        <span
          aria-hidden="true"
          className="text-muted-foreground pointer-events-none col-start-1 row-start-1 me-3 justify-self-end text-xs tabular-nums"
        >
          {`${count} / ${total}`}
        </span>
      </div>
    </div>
  );
}
