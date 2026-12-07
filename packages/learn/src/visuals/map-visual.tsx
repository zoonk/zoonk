"use client";

import { type BaseMapDrawing } from "@zoonk/core/library/activities/base-maps/base-map-drawing";
import { baseMapIndex } from "@zoonk/core/library/activities/base-maps/base-map-index";
import { type MapVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { Suspense, useId, useState } from "react";
import { DataNote } from "../_components/data-note";
import { useBaseMap } from "../maps/base-map-store";
import { SIDE_LEGEND_MIN_ASPECT, mapClassTones, mapCrop, mapEntries } from "../maps/map-classes";
import { ChartFigure } from "./chart-frame";
import { MapEnlargeButton } from "./map-enlarged";
import {
  MapAsList,
  MapDrawing,
  type MapFigureData,
  MapLegend,
  MapReadout,
  type MapSelection,
} from "./map-parts";

function MapDataNote({ visual }: { visual: MapVisual }) {
  const hasValues = visual.classes.some((item) =>
    item.regions.some((region) => region.value !== null),
  );

  return visual.source || hasValues ? (
    <DataNote source={visual.source} url={visual.sourceUrl} />
  ) : null;
}

function MapFigure({
  compact,
  drawing,
  readoutId,
  state,
}: {
  compact: boolean;
  drawing: BaseMapDrawing | null;
  readoutId: string;
  state: MapFigureData;
}) {
  const { crop, visual } = state;
  const side = compact && crop.height / crop.width >= SIDE_LEGEND_MIN_ASPECT;

  return (
    <ChartFigure
      action={
        <MapEnlargeButton readoutId={readoutId} state={drawing ? { ...state, drawing } : null} />
      }
      slot="map-visual"
      title={visual.title}
    >
      <div className="@container flex flex-col gap-3">
        <div
          className={cn(
            "flex flex-col gap-3",
            side && "@2xs:flex-row @2xs:items-center @2xs:gap-4",
          )}
        >
          <div
            className={cn(
              "relative h-auto",
              compact ? "max-h-80" : "max-h-96",
              side ? "w-full @2xs:w-auto @2xs:min-w-0 @2xs:flex-1" : "w-full",
            )}
            style={{ aspectRatio: `${crop.width} / ${crop.height}` }}
          >
            {drawing ? (
              <MapDrawing
                className="absolute inset-0 h-full w-full"
                state={{ ...state, drawing }}
              />
            ) : (
              <Skeleton aria-hidden="true" className="absolute inset-0 size-full" />
            )}
          </div>
          <div className={side ? "min-w-0 @2xs:max-w-1/2 @2xs:shrink-0" : "min-w-0"}>
            <MapLegend column={side} readoutId={readoutId} state={state} />
          </div>
        </div>
        <MapReadout id={readoutId} state={state} />
      </div>
      <MapDataNote visual={visual} />
    </ChartFigure>
  );
}

function LoadedMap(props: Omit<Parameters<typeof MapFigure>[0], "drawing">) {
  const drawing = useBaseMap(props.state.visual.baseMapId);
  const { visual } = props.state;

  return drawing ? (
    <MapFigure {...props} drawing={drawing} />
  ) : (
    <ChartFigure slot="map-visual" title={visual.title}>
      <MapAsList visual={visual} />
      <MapDataNote visual={visual} />
    </ChartFigure>
  );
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
  const readoutId = useId();
  const [picked, setPicked] = useState<{ selection: MapSelection; visual: MapVisual } | null>(null);
  const selection = picked?.visual === visual ? picked.selection : null;
  const index = baseMapIndex[visual.baseMapId];

  if (!index) {
    return (
      <ChartFigure className={className} slot="map-visual" title={visual.title}>
        <MapAsList visual={visual} />
        <MapDataNote visual={visual} />
      </ChartFigure>
    );
  }

  const crop = mapCrop({ drawing: index, visual });

  const state: MapFigureData = {
    crop,
    entries: mapEntries(visual),
    onSelect: (next) => setPicked({ selection: next, visual }),
    selection,
    tones: mapClassTones(visual),
    visual,
  };

  return (
    <div className={cn("w-full", className)}>
      <Suspense
        fallback={
          <MapFigure compact={compact} drawing={null} readoutId={readoutId} state={state} />
        }
      >
        <LoadedMap compact={compact} readoutId={readoutId} state={state} />
      </Suspense>
    </div>
  );
}
