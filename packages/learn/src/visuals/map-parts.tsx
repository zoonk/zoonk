"use client";

import { type BaseMapDrawing } from "@zoonk/core/library/activities/base-maps/base-map-drawing";
import { type MapVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { writtenFractionDigits } from "@zoonk/utils/localized-number";
import { useAppLocale } from "../_utils/locale";
import { useFormatNumber } from "../_utils/use-format-number";
import {
  type MapEntry,
  type MapTone,
  mapClassTones,
  mapEntries,
  sortedRegions,
} from "../maps/map-classes";
import { pickMapRegion } from "../maps/map-hit";
import { MapShapes } from "../maps/map-shapes";
import { type MapBox } from "../maps/map-viewport";

export type MapSelection =
  | { classIndex: number; kind: "class" }
  | { id: string; kind: "region" }
  | null;

export type MapFigureData = {
  crop: MapBox;
  entries: Map<string, MapEntry>;
  onSelect: (selection: MapSelection) => void;
  selection: MapSelection;
  tones: MapTone[];
  visual: MapVisual;
};

export type MapFigureState = MapFigureData & { drawing: BaseMapDrawing };

export function regionAtTap({
  drawing,
  entries,
  point,
  svg,
}: {
  drawing: BaseMapDrawing;
  entries: Pick<ReadonlySet<string>, "has">;
  point: { x: number; y: number };
  svg: SVGSVGElement;
}): string | null {
  const hit = document
    .elementsFromPoint(point.x, point.y)
    .find(
      (element): element is SVGPathElement =>
        element instanceof SVGPathElement &&
        svg.contains(element) &&
        Boolean(element.dataset.region),
    );

  const matrix = svg.getScreenCTM();

  const regions = matrix
    ? drawing.regions
        .filter((region) => entries.has(region.id))
        .map(({ box, id }) => {
          const start = new DOMPoint(box.x, box.y).matrixTransform(matrix);
          const end = new DOMPoint(box.x + box.width, box.y + box.height).matrixTransform(matrix);

          return {
            box: { height: end.y - start.y, width: end.x - start.x, x: start.x, y: start.y },
            id,
          };
        })
    : [];

  return pickMapRegion({ hitId: hit?.dataset.region ?? null, point, regions });
}

export function createMapTap({ drawing, entries, onSelect, selection }: MapFigureState) {
  return (svg: SVGSVGElement, point: { x: number; y: number }) => {
    const id = regionAtTap({ drawing, entries, point, svg });
    const same = selection?.kind === "region" && selection.id === id;
    onSelect(id && !same ? { id, kind: "region" } : null);
  };
}

export function MapVisualShapes({
  drawing,
  entries,
  selection,
  tones,
}: Pick<MapFigureState, "drawing" | "entries" | "selection" | "tones">) {
  const selected =
    selection?.kind === "region"
      ? drawing.regions.find((region) => region.id === selection.id)
      : undefined;

  return (
    <>
      <MapShapes
        className="stroke-card contrast-more:stroke-foreground"
        drawing={drawing}
        fill={(region) => {
          const entry = entries.get(region.id);

          if (!entry) {
            return "fill-muted";
          }

          const dimmed = selection?.kind === "class" && selection.classIndex !== entry.classIndex;
          return dimmed ? "fill-muted" : (tones[entry.classIndex]?.fill ?? "fill-muted");
        }}
      />

      {selected && (
        <path
          className="stroke-foreground fill-none"
          d={selected.path}
          strokeLinejoin="round"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </>
  );
}

export function MapDrawing({ className, state }: { className?: string; state: MapFigureState }) {
  return (
    <MapSurface className={className} crop={state.crop} tap={createMapTap(state)}>
      <MapVisualShapes {...state} />
    </MapSurface>
  );
}

export function MapSurface({
  children,
  className,
  crop,
  tap,
}: {
  children: React.ReactNode;
  className?: string;
  crop: MapBox;
  tap?: ReturnType<typeof createMapTap>;
}) {
  return (
    <svg
      aria-hidden="true"
      className={cn("block h-auto max-h-96 select-none", tap && "cursor-pointer", className)}
      data-slot="map-drawing"
      // oxlint-disable-next-line zoonk/held-press-control -- The drawing is hidden from assistive tech and answers taps only; the legend is the keyboard's and the screen reader's way in.
      onClick={tap && ((event) => tap(event.currentTarget, { x: event.clientX, y: event.clientY }))}
      style={{ aspectRatio: `${crop.width} / ${crop.height}` }}
      viewBox={`${crop.x} ${crop.y} ${crop.width} ${crop.height}`}
    >
      {children}
    </svg>
  );
}

export function Swatch({ className, tone }: { className?: string; tone: MapTone | undefined }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "ring-foreground/10 size-3.5 shrink-0 rounded-[4px] ring-1 ring-inset",
        tone?.swatch,
        className,
      )}
    />
  );
}

export function MapLegend({
  column = false,
  readoutId,
  state,
}: {
  column?: boolean;
  readoutId: string;
  state: MapFigureData;
}) {
  const { onSelect, selection, tones, visual } = state;
  const picked = selection?.kind === "class" ? selection.classIndex : null;

  return (
    <ul
      className={cn("grid min-w-0 grid-cols-1 gap-1", !column && "@2xs:grid-cols-2 @2xs:gap-x-3")}
      data-slot="map-legend"
    >
      {visual.classes.map((mapClass, index) => {
        const isPicked = picked === index;
        const isDimmed = picked !== null && !isPicked;

        return (
          <li className="min-w-0" key={mapClass.label}>
            <button
              aria-controls={readoutId}
              aria-expanded={isPicked}
              className={cn(
                "focus-visible:ring-ring/50 min-h-control flex w-full items-center gap-2 rounded-lg px-2 text-start text-sm outline-none focus-visible:ring-[3px] motion-safe:transition-colors",
                isPicked ? "bg-muted ring-border ring-1 ring-inset" : "hover:bg-muted/60",
                isDimmed && "text-muted-foreground",
              )}
              onClick={() => onSelect(isPicked ? null : { classIndex: index, kind: "class" })}
              type="button"
            >
              <Swatch className={isDimmed ? "opacity-35" : undefined} tone={tones[index]} />
              <span className="min-w-0 text-pretty">{mapClass.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function RegionValue({ entry, visual }: { entry: MapEntry; visual: MapVisual }) {
  const format = useFormatNumber();

  if (entry.value === null) {
    return visual.classes[entry.classIndex]?.label ?? null;
  }

  return format(entry.value, {
    maximumFractionDigits: writtenFractionDigits(entry.value),
    unit: visual.unit ?? undefined,
  });
}

function MapClassRegions({
  label,
  regions,
  visual,
}: {
  label?: string;
  regions: readonly MapEntry[];
  visual: MapVisual;
}) {
  const locale = useAppLocale();
  const format = useFormatNumber();

  return (
    <ul aria-label={label} className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm @2xs:grid-cols-2">
      {sortedRegions(regions, locale).map((entry) => (
        <li className="flex min-w-0 items-baseline justify-between gap-3" key={entry.id}>
          <span className="min-w-0">{entry.name}</span>
          {entry.value !== null && (
            <span className="text-foreground tabular-nums">
              {format(entry.value, {
                maximumFractionDigits: writtenFractionDigits(entry.value),
                unit: visual.unit ?? undefined,
              })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function MapReadout({
  id,
  showClassRegions = false,
  state,
}: {
  id: string;
  showClassRegions?: boolean;
  state: MapFigureData;
}) {
  const { entries, selection, tones, visual } = state;
  const region = selection?.kind === "region" ? entries.get(selection.id) : undefined;
  const picked = selection?.kind === "class" ? visual.classes[selection.classIndex] : undefined;

  return (
    <div
      className={cn("empty:hidden", picked && !showClassRegions && "sr-only")}
      data-slot="map-readout"
      id={id}
    >
      {region && (
        <p className="border-border flex items-center gap-2 border-t pt-3 text-sm">
          <Swatch tone={tones[region.classIndex]} />
          <span className="font-semibold">{region.name}</span>
          <span className="tabular-nums">
            <RegionValue entry={region} visual={visual} />
          </span>
        </p>
      )}

      {picked && selection?.kind === "class" && (
        <div className="border-border border-t pt-3">
          <MapClassRegions
            label={picked.label}
            regions={[...entries.values()].filter(
              (entry) => entry.classIndex === selection.classIndex,
            )}
            visual={visual}
          />
        </div>
      )}
    </div>
  );
}

export function MapAsList({ visual }: { visual: MapVisual }) {
  const tones = mapClassTones(visual);
  const entries = [...mapEntries(visual).values()];

  return (
    <div className="@container flex flex-col gap-4" data-slot="map-list">
      {visual.classes.map((mapClass, index) => (
        <div className="flex flex-col gap-1.5" key={mapClass.label}>
          <p aria-hidden="true" className="flex items-center gap-2 text-sm font-medium">
            <Swatch tone={tones[index]} />
            {mapClass.label}
          </p>
          <MapClassRegions
            label={mapClass.label}
            regions={entries.filter((entry) => entry.classIndex === index)}
            visual={visual}
          />
        </div>
      ))}
    </div>
  );
}
