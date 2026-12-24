"use client";

import { getActivityBaseMap } from "@zoonk/core/library/activities/base-maps";
import { type BaseMapDrawing } from "@zoonk/core/library/activities/base-maps/base-map-drawing";
import { projectPlace } from "@zoonk/core/library/activities/base-maps/base-map-projection";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { usePracticeMap } from "@zoonk/learn/maps/base-map-store";
import { MAP_MAX_ASPECT, fitViewport } from "@zoonk/learn/maps/map-viewport";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Button } from "@zoonk/ui/components/button";
import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { z } from "zod";
import {
  ACTIVITY_CARD_CLASS,
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { BaseMapView, MapFrame, type MapPin } from "./base-map-view";
import { spreadPins } from "./map-viewport";
import { RegionPractice } from "./region-practice";
import { useBaseMapLabels, useBaseMapName, useBaseMapNote } from "./use-base-map-words";

const selectedIdSchema = z.string().nullable();
const visitedSchema = z.array(z.string());

type MapExplorerProps = ActivityRendererProps<"mapExplorer">;
type Place = MapExplorerProps["content"]["fields"]["places"][number];

const PIN_SPACING = 40;
const MAX_MAP_HEIGHT = 440;
/** On a wide screen a question about the map sits under it, with its answers. */
const MAX_ASKED_HEIGHT = 300;

const LEGEND_CLASS: Record<string, string> = {
  groupA: "bg-viz-accent-soft",
  groupB: "bg-viz-highlight-soft",
  groupC: "bg-viz-secondary-soft",
};

function MapLegend({
  drawing,
  labelText,
}: {
  drawing: BaseMapDrawing;
  labelText: (key: string | null, text: string) => string;
}) {
  if (drawing.legend.length === 0) {
    return null;
  }

  return (
    <ul aria-hidden="true" className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {drawing.legend.map((item) => (
        <li className="flex items-center gap-1.5" key={item.key}>
          <span
            className={cn(
              "border-viz-grid size-3 rounded-sm border",
              LEGEND_CLASS[item.tone] ?? "bg-background",
            )}
          />
          {labelText(item.key, item.key)}
        </li>
      ))}
    </ul>
  );
}

function PlaceDetails({ number, place }: { number: number; place: Place }) {
  return (
    <div className={cn(ACTIVITY_CARD_CLASS, "flex flex-wrap gap-3")} data-slot="map-place-details">
      <span className="bg-viz-accent text-background flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums">
        {number}
      </span>
      <div className="flex min-w-0 flex-1 basis-[12ch] flex-col gap-0.5 wrap-anywhere">
        <p className="text-sm leading-snug font-semibold">{place.label}</p>
        <p className="text-muted-foreground text-sm leading-relaxed">
          <LessonRichText text={place.reveals} />
        </p>
      </div>
    </div>
  );
}

function layoutPins({
  drawing,
  maxHeight,
  places,
  selectedId,
  visited,
  width,
}: {
  drawing: BaseMapDrawing;
  maxHeight: number;
  places: readonly Place[];
  selectedId: string | null;
  visited: readonly string[];
  width: number;
}) {
  const projected = places.flatMap((place, index) => {
    const point = projectPlace(drawing.projection, place);
    return point ? [{ index, place, point }] : [];
  });

  const crop = fitViewport({
    map: drawing,
    maxAspect: maxHeight / width,
    maxZoom: drawing.maxZoom,
    minAspect: drawing.streets.length > 0 ? Math.min(MAP_MAX_ASPECT, maxHeight / width) : undefined,
    points: projected.map((item) => item.point),
  });

  const scale = width / crop.width;
  const height = Math.round(crop.height * scale);

  const spots = projected.map((item) => ({
    x: (item.point.x - crop.x) * scale,
    y: (item.point.y - crop.y) * scale,
  }));

  const shown = spreadPins({ distance: PIN_SPACING, frame: { height, width }, points: spots });

  const pins: MapPin[] = projected.map((item, index) => ({
    id: item.place.id,
    isSelected: item.place.id === selectedId,
    isVisited: visited.includes(item.place.id),
    label: item.place.label,
    number: item.index + 1,
    shown: shown[index] ?? { x: 0, y: 0 },
    spot: spots[index] ?? { x: 0, y: 0 },
  }));

  return { crop, height, pins };
}

function questionReferences(check: MapExplorerProps["content"]["check"]): string {
  if (check.kind === "choice") {
    return [check.question, ...check.options.map((option) => option.text)].join(" ");
  }

  return check.kind === "numeric" ? check.question : "";
}

function MapCanvas({
  content,
  drawing,
  labelId,
  preview = false,
}: Pick<MapExplorerProps, "content" | "labelId" | "preview"> & { drawing: BaseMapDrawing }) {
  const t = useExtracted();
  const format = useFormatNumber();
  const labelText = useBaseMapLabels();
  const mapName = useBaseMapName();
  const mapNote = useBaseMapNote();
  const { fields } = content;

  const { ref, width } = useMeasuredWidth<HTMLDivElement>();

  const [selectedId, setSelectedId] = usePracticeState<string | null>(
    "selectedId",
    selectedIdSchema,
    null,
  );

  const [visited, setVisited] = usePracticeState<string[]>("visited", visitedSchema, []);

  const { crop, height, pins } = layoutPins({
    drawing,
    maxHeight: preview ? MAX_ASKED_HEIGHT : MAX_MAP_HEIGHT,
    places: fields.places,
    selectedId,
    visited,
    width,
  });

  const selectedIndex = fields.places.findIndex((place) => place.id === selectedId);
  const selected = fields.places[selectedIndex];
  const baseMap = getActivityBaseMap(fields.baseMapId);
  const name = baseMap ? mapName(baseMap.id) : "";
  const note = baseMap ? mapNote(baseMap.id) : null;

  function select(id: string) {
    setSelectedId(id);
    setVisited((current) => (current.includes(id) ? current : [...current, id]));
  }

  return (
    <ActivityCanvas labelId={labelId}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="text-sm font-medium">{name}</p>
        {!preview && (
          <ActivityCanvasLabel className="max-w-full min-w-0 tabular-nums">
            {t("{count} of {total} clues found", {
              count: format(visited.length),
              total: format(fields.places.length),
            })}
          </ActivityCanvasLabel>
        )}
      </div>

      <MapFrame ref={ref}>
        <BaseMapView
          crop={crop}
          drawing={drawing}
          references={[
            questionReferences(content.check),
            ...fields.places.map((place) => place.label),
          ].join(" ")}
          question={
            content.check.kind === "choice" || content.check.kind === "numeric"
              ? content.check.question
              : ""
          }
          height={height}
          labelText={labelText}
          onSelect={select}
          pins={pins}
          width={width}
        />
      </MapFrame>

      <div aria-live="polite" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <MapLegend drawing={drawing} labelText={labelText} />
          {note && <ActivityCanvasLabel>{note}</ActivityCanvasLabel>}
        </div>

        {selected && <PlaceDetails number={selectedIndex + 1} place={selected} />}
      </div>

      <ActivityTextAlternative>
        {t("{map} with {count} places to explore: {places}.", {
          count: format(fields.places.length),
          map: name,
          places: fields.places.map((place, index) => `${index + 1}. ${place.label}`).join(", "),
        })}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}

function MapUnavailable({ labelId }: { labelId: string }) {
  const t = useExtracted();

  return (
    <ActivityCanvas labelId={labelId}>
      <p className="text-muted-foreground text-sm">
        {t("This map can’t be shown. Continue to the next screen.")}
      </p>
    </ActivityCanvas>
  );
}

export function MapExplorerActivity(props: MapExplorerProps) {
  const { content, labelId, preview } = props;
  const { drawing, retry } = usePracticeMap(content.fields.baseMapId);
  const t = useExtracted();

  if (content.fields.target) {
    if (!drawing) {
      return (
        <ActivityCanvas labelId={labelId}>
          <div role="alert" className="flex flex-col items-start gap-2">
            <p className="text-section">{t("This page didn’t load")}</p>
            <p className="text-muted-foreground text-sm">
              {t("Check your connection and try again.")}
            </p>
            <Button variant="outline" onClick={retry}>
              {t("Try again")}
            </Button>
          </div>
        </ActivityCanvas>
      );
    }

    return <RegionPractice {...props} drawing={drawing} target={content.fields.target} />;
  }

  return drawing ? (
    <MapCanvas content={content} drawing={drawing} labelId={labelId} preview={preview} />
  ) : (
    <MapUnavailable labelId={labelId} />
  );
}
