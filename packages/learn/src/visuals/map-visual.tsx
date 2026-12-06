"use client";

import { type BaseMapDrawing } from "@zoonk/core/library/activities/base-maps/base-map-drawing";
import { type MapVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { Suspense, useId, useState } from "react";
import { useBaseMap } from "../maps/base-map-store";
import { SIDE_LEGEND_MIN_ASPECT, mapClassTones, mapCrop, mapEntries } from "../maps/map-classes";
import { ChartFigure } from "./chart-frame";
import { MapEnlargeButton } from "./map-enlarged";
import {
  MapAsList,
  MapDrawing,
  type MapFigureState,
  MapLegend,
  MapReadout,
  type MapSelection,
} from "./map-parts";

function DrawnMap({
  compact,
  drawing,
  visual,
}: {
  compact: boolean;
  drawing: BaseMapDrawing;
  visual: MapVisual;
}) {
  const readoutId = useId();
  const [selection, setSelection] = useState<MapSelection>(null);
  const crop = mapCrop({ drawing, visual });
  const side = compact && crop.height / crop.width >= SIDE_LEGEND_MIN_ASPECT;

  const state: MapFigureState = {
    crop,
    drawing,
    entries: mapEntries(visual),
    onSelect: setSelection,
    selection,
    tones: mapClassTones(visual),
    visual,
  };

  return (
    <ChartFigure
      action={<MapEnlargeButton readoutId={readoutId} state={state} />}
      slot="map-visual"
      source={visual.source}
      title={visual.title}
    >
      <div className="@container flex flex-col gap-3">
        <div
          className={cn(
            "flex flex-col gap-3",
            side && "@2xs:flex-row @2xs:items-center @2xs:gap-4",
          )}
        >
          <MapDrawing
            className={side ? "w-full @2xs:w-auto @2xs:min-w-0 @2xs:flex-1" : "w-full"}
            state={state}
          />
          <div className={side ? "min-w-0 @2xs:max-w-1/2 @2xs:shrink-0" : "min-w-0"}>
            <MapLegend column={side} readoutId={readoutId} state={state} />
          </div>
        </div>

        <MapReadout id={readoutId} state={state} />
      </div>
    </ChartFigure>
  );
}

function LoadedMap({ compact, visual }: { compact: boolean; visual: MapVisual }) {
  const drawing = useBaseMap(visual.baseMapId);

  if (!drawing) {
    return (
      <ChartFigure slot="map-visual" source={visual.source} title={visual.title}>
        <MapAsList visual={visual} />
      </ChartFigure>
    );
  }

  return <DrawnMap compact={compact} drawing={drawing} visual={visual} />;
}

export function MapVisualView({
  className,
  compact = false,
  visual,
}: {
  className?: string;
  compact?: boolean;
  visual: MapVisual;
}) {
  return (
    <div className={cn("w-full", className)}>
      <Suspense>
        <LoadedMap compact={compact} visual={visual} />
      </Suspense>
    </div>
  );
}
