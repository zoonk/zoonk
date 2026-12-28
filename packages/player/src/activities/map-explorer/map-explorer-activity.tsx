"use client";

import { getActivityBaseMap } from "@zoonk/core/library/activities/base-maps";
import { type BaseMapDrawing } from "@zoonk/core/library/activities/base-maps/base-map-drawing";
import { projectPlace } from "@zoonk/core/library/activities/base-maps/base-map-projection";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { usePracticeMap } from "@zoonk/learn/maps/base-map-store";
import { MAP_MAX_ASPECT, fitViewport } from "@zoonk/learn/maps/map-viewport";
import { Button } from "@zoonk/ui/components/button";
import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { TryResult } from "../../lesson/feedback/try-result";
import { ActivityBarAction } from "../_components/activity-bar-action";
import {
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { useCanvasQuestion } from "../_utils/canvas-question";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { BaseMapView, MapFrame, type MapPin } from "./base-map-view";
import { spreadPins } from "./map-viewport";
import { RegionPractice } from "./region-practice";
import { useBaseMapLabels, useBaseMapName, useBaseMapNote } from "./use-base-map-words";

const selectedIdSchema = z.string().nullable();
const isAskedSchema = z.boolean();
const visitedSchema = z.array(z.string());

type MapExplorerProps = ActivityRendererProps<"mapExplorer">;
type Place = MapExplorerProps["content"]["fields"]["places"][number];

const PIN_SPACING = 40;
const MAX_MAP_HEIGHT = 440;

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

function layoutPins({
  drawing,
  places,
  selectedId,
  visited,
  width,
}: {
  drawing: BaseMapDrawing;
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
    maxAspect: MAX_MAP_HEIGHT / width,
    maxZoom: drawing.maxZoom,
    minAspect: drawing.streets.length > 0 ? MAP_MAX_ASPECT : undefined,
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
  answer,
  content,
  drawing,
  labelId,
  missed = false,
  phase,
}: Pick<MapExplorerProps, "answer" | "content" | "labelId" | "missed" | "phase"> & {
  drawing: BaseMapDrawing;
}) {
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

  // The clues come first: a question about them waits until every one was read.
  const [isAsked, setIsAsked] = usePracticeState(
    "isAsked",
    isAskedSchema,
    answer !== null || phase !== "answering",
  );

  const hasAll = visited.length >= fields.places.length;
  const isSearching = phase === "answering" && !isAsked;
  useCanvasQuestion(isSearching);

  const clue = selected && {
    line: selected.reveals,
    word: `${String(selectedIndex + 1)}. ${selected.label}`,
  };

  return (
    <ActivityCanvas labelId={labelId}>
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

      <MapLegend drawing={drawing} labelText={labelText} />
      {note && <ActivityCanvasLabel>{note}</ActivityCanvasLabel>}

      {clue && !missed && phase !== "checked" && <TryResult {...clue} tone="neutral" />}

      {isSearching && (
        <ActivityBarAction
          disabled={!hasAll}
          onPress={() => {
            setSelectedId(null);
            setIsAsked(true);
          }}
        >
          {t("Continue")}
        </ActivityBarAction>
      )}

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

function MapLoadFailure({ labelId, onRetry }: { labelId: string; onRetry: () => void }) {
  const t = useExtracted();

  return (
    <ActivityCanvas labelId={labelId}>
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-section">{t("This page didn’t load")}</p>
        <p className="text-muted-foreground text-sm">{t("Check your connection and try again.")}</p>
        <Button variant="outline" onClick={onRetry}>
          {t("Try again")}
        </Button>
      </div>
    </ActivityCanvas>
  );
}

export function MapExplorerActivity(props: MapExplorerProps) {
  const { content, labelId } = props;
  const { drawing, retry } = usePracticeMap(content.fields.baseMapId);

  if (!drawing) {
    return <MapLoadFailure labelId={labelId} onRetry={retry} />;
  }

  return content.fields.target ? (
    <RegionPractice {...props} drawing={drawing} target={content.fields.target} />
  ) : (
    <MapCanvas
      answer={props.answer}
      content={content}
      drawing={drawing}
      labelId={labelId}
      missed={props.missed}
      phase={props.phase}
    />
  );
}
