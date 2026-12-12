"use client";

import { Button } from "@zoonk/ui/components/button";
import { Maximize2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import {
  ZoomDialog,
  ZoomDialogControls,
  ZoomDialogDescription,
  ZoomDialogHeader,
  ZoomDialogPopup,
  ZoomDialogTitle,
} from "../_components/zoom-dialog";
import { fitSide } from "../mind-maps/_utils/pan-zoom";
import { usePanZoom } from "../mind-maps/use-pan-zoom";
import {
  type MapFigureState,
  MapLegend,
  MapReadout,
  MapVisualShapes,
  createMapTap,
} from "./map-parts";

const TAP_SLOP = 6;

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

      <ZoomDialogControls
        onFit={zoom.fit}
        onZoomIn={zoom.zoomIn}
        onZoomOut={zoom.zoomOut}
        scale={view.scale}
      />
    </div>
  );
}

export function MapEnlargeButton({
  readoutId,
  state,
}: {
  readoutId: string;
  state: MapFigureState | null;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const zoom = usePanZoom();
  const enlargedReadoutId = `${readoutId}-enlarged`;

  return (
    <>
      <Button
        className="text-muted-foreground"
        disabled={!state}
        onClick={() => setOpen(true)}
        size="icon-sm"
        variant="ghost"
      >
        <Maximize2Icon aria-hidden="true" />
        <span className="sr-only">{t("Enlarge map")}</span>
      </Button>

      {state && (
        <ZoomDialog
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              zoom.fit();
            }

            setOpen(isOpen);
          }}
          open={open}
        >
          <ZoomDialogPopup data-slot="map-enlarged" onKeyDown={zoom.onKeyDown}>
            <ZoomDialogHeader>
              <ZoomDialogTitle>{state.visual.title}</ZoomDialogTitle>
              <span aria-hidden="true" className="size-(--control-height) shrink-0" />
            </ZoomDialogHeader>
            <ZoomDialogDescription />

            <ZoomedMap state={state} zoom={zoom} />

            <div className="border-border max-h-[45%] shrink-0 overflow-y-auto border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <div className="@container mx-auto flex w-full max-w-2xl flex-col gap-3">
                <MapLegend readoutId={enlargedReadoutId} state={state} />
                <MapReadout id={enlargedReadoutId} showClassRegions state={state} />
              </div>
            </div>
          </ZoomDialogPopup>
        </ZoomDialog>
      )}
    </>
  );
}
