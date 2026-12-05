"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "@zoonk/ui/components/dialog";
import { cn } from "@zoonk/ui/lib/utils";
import { Maximize2Icon, MinusIcon, PlusIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { TASK_TITLE_CLASS } from "../_components/task-header";
import { MAX_SCALE, fitSide } from "../mind-maps/_utils/pan-zoom";
import { usePanZoom } from "../mind-maps/use-pan-zoom";
import {
  type MapFigureState,
  MapLegend,
  MapReadout,
  MapVisualShapes,
  createMapTap,
} from "./map-parts";

/** A press that moves farther than this, in CSS pixels, was a drag, not a tap. */
const TAP_SLOP = 6;

function ZoomControls({ zoom }: { zoom: ReturnType<typeof usePanZoom> }) {
  const t = useExtracted();
  const { fit, view, zoomIn, zoomOut } = zoom;

  return (
    <div className="bg-background ring-border absolute inset-e-4 bottom-4 flex flex-col overflow-hidden rounded-xl shadow-sm ring-1">
      <Button
        className="rounded-none"
        disabled={view.scale >= MAX_SCALE}
        onClick={zoomIn}
        size="icon-bar"
        variant="ghost"
      >
        <PlusIcon aria-hidden="true" />
        <span className="sr-only">{t("Zoom in")}</span>
      </Button>
      <Button
        className="border-border rounded-none border-t"
        disabled={view.scale <= 1}
        onClick={zoomOut}
        size="icon-bar"
        variant="ghost"
      >
        <MinusIcon aria-hidden="true" />
        <span className="sr-only">{t("Zoom out")}</span>
      </Button>
      <Button
        className="border-border rounded-none border-t"
        disabled={view.scale <= 1 && view.x === 0 && view.y === 0}
        onClick={fit}
        size="icon-bar"
        variant="ghost"
      >
        <RotateCcwIcon aria-hidden="true" />
        <span className="sr-only">{t("Fit to screen")}</span>
      </Button>
    </div>
  );
}

function ZoomedMap({
  state,
  zoom,
}: {
  state: MapFigureState;
  zoom: ReturnType<typeof usePanZoom>;
}) {
  const { crop } = state;
  const { frame, frameProps, view } = zoom;
  const side = fitSide(frame) * view.scale;
  const tap = createMapTap(state);
  const pressedAt = useRef<{ x: number; y: number } | null>(null);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- The drawing is hidden from assistive tech and answers taps only; the keyboard pans and zooms it (usePanZoom) and reaches its data through the legend. */}
      <div
        className="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing"
        data-slot="map-zoom-frame"
        {...frameProps}
        // oxlint-disable-next-line zoonk/held-press-control -- A tap on the drawing picks a region; the legend is the keyboard's way to the same data.
        onClick={(event) => {
          const start = pressedAt.current;
          const svg = event.currentTarget.querySelector("svg");
          const moved = start ? Math.hypot(event.clientX - start.x, event.clientY - start.y) : 0;

          if (svg && moved <= TAP_SLOP) {
            tap(svg, { x: event.clientX, y: event.clientY });
          }
        }}
        onPointerDown={(event) => {
          pressedAt.current = { x: event.clientX, y: event.clientY };
          frameProps.onPointerDown(event);
        }}
      >
        {side > 0 && (
          <svg
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 block max-w-none"
            height={side}
            preserveAspectRatio="xMidYMid meet"
            style={{ transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px)` }}
            viewBox={`${crop.x} ${crop.y} ${crop.width} ${crop.height}`}
            width={side}
          >
            <MapVisualShapes {...state} />
          </svg>
        )}
      </div>

      {/* Beside the frame, not in it: the frame captures the pointer, which would swallow taps. */}
      <ZoomControls zoom={zoom} />
    </div>
  );
}

function EnlargedHeader({ title }: { title: string }) {
  const t = useExtracted();

  return (
    <header className="border-border flex items-center gap-2 border-b px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
      <DialogClose render={<Button edge="start" size="icon-bar" variant="ghost" />}>
        <XIcon aria-hidden="true" />
        <span className="sr-only">{t("Close")}</span>
      </DialogClose>

      <DialogTitle
        className={cn("line-clamp-2 min-w-0 flex-1 text-center text-balance", TASK_TITLE_CLASS)}
      >
        {title}
      </DialogTitle>

      <span aria-hidden="true" className="size-(--control-height) shrink-0" />
    </header>
  );
}

/**
 * The map full screen: pinch, scroll, drag or the buttons to zoom and move, with the legend and the
 * readout pinned under it and the same taps as the figure.
 */
export function MapEnlargeButton({
  readoutId,
  state,
}: {
  readoutId: string;
  state: MapFigureState;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const zoom = usePanZoom({ active: open });
  const enlargedReadoutId = `${readoutId}-enlarged`;

  return (
    <>
      <Button
        className="text-muted-foreground"
        onClick={() => setOpen(true)}
        size="icon-sm"
        variant="ghost"
      >
        <Maximize2Icon aria-hidden="true" />
        <span className="sr-only">{t("Enlarge map")}</span>
      </Button>

      <Dialog
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            zoom.fit();
          }

          setOpen(isOpen);
        }}
        open={open}
      >
        <DialogPortal>
          <DialogPopup
            className="data-open:animate-in data-open:fade-in data-closed:animate-out data-closed:fade-out fixed inset-0 z-50 flex flex-col duration-150 motion-reduce:animate-none"
            data-slot="map-enlarged"
          >
            <EnlargedHeader title={state.visual.title} />

            <DialogDescription className="sr-only">
              {t("Pinch, scroll or use + and - to zoom; drag or use the arrows to move.")}
            </DialogDescription>

            <ZoomedMap state={state} zoom={zoom} />

            <div className="border-border @container flex max-h-[45%] shrink-0 flex-col gap-3 overflow-y-auto border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <MapLegend readoutId={enlargedReadoutId} state={state} />
              <MapReadout id={enlargedReadoutId} state={state} />
            </div>
          </DialogPopup>
        </DialogPortal>
      </Dialog>
    </>
  );
}
