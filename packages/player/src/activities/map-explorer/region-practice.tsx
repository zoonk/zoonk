"use client";

import { type BaseMapDrawing } from "@zoonk/core/library/activities/base-maps/base-map-drawing";
import { mapRegions, readRegions, regionName } from "@zoonk/core/library/activities/map-regions";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { type MapTone, mapClassTones } from "@zoonk/learn/maps/map-classes";
import { MapShapes } from "@zoonk/learn/maps/map-shapes";
import { type MapPoint } from "@zoonk/learn/maps/map-viewport";
import { MapSurface, Swatch, regionAtTap } from "@zoonk/learn/visuals/map-parts";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { cn } from "@zoonk/ui/lib/utils";
import { writtenFractionDigits } from "@zoonk/utils/localized-number";
import { useExtracted } from "next-intl";
import { ActivityCanvas } from "../_components/activity-canvas";
import { type ActivityPractice } from "../_utils/define-activity-renderer";
import { useAnswerOnTouch } from "../_utils/use-answer-on-touch";
import { type ActivityRendererProps } from "../activity-renderer";
import { useBaseMapLabels, useRegionPositions } from "./use-base-map-words";

type Props = ActivityRendererProps<"mapExplorer">;
type Target = NonNullable<Props["content"]["fields"]["target"]>;
type Region = { id: string; name: string };
type Reading = { tone: MapTone | undefined; label: string };

const MAX_TONES = 5;

function useLegend(target: Target | undefined) {
  const { legend = [], unit } = target ?? {};
  const format = useFormatNumber();
  const numeric = legend[0]?.value !== undefined;

  const levels = [...new Set(legend.map((item) => item.value ?? item.category))];

  if (numeric) {
    levels.sort((a, b) => Number(a) - Number(b));
  }

  const classes = numeric ? levels.slice(0, MAX_TONES) : levels;
  const tones = mapClassTones({ classes, scale: numeric ? "ranges" : "categories" });

  return new Map(
    legend.map(({ id, category, value }) => {
      const index = levels.indexOf(value ?? category);
      const tone = tones[Math.floor((index * classes.length) / levels.length)];

      const label =
        value === undefined
          ? (category ?? "")
          : format(value, { maximumFractionDigits: writtenFractionDigits(value), unit });

      return [id, { label, tone }];
    }),
  );
}

function RegionResult({
  names,
  picked,
  correct,
  legend,
}: {
  names: Map<string, string>;
  picked: string[];
  correct: string[];
  legend: Map<string, Reading>;
}) {
  const t = useExtracted();
  const format = new Intl.ListFormat(useAppLocale());
  const list = (ids: string[]) => format.format(ids.map((id) => names.get(id) ?? id));
  const hideRepeat = picked.length === correct.length && picked.every((id) => correct.includes(id));

  return (
    <div className="flex flex-col gap-2 text-sm">
      {picked.length > 0 && (
        <p>
          <span className="text-muted-foreground">{t("Your answer")}</span>{" "}
          <strong>{list(picked)}</strong>
        </p>
      )}
      {!hideRepeat && (
        <p>
          <span className="text-success-text">{t("Correct answer")}</span>{" "}
          <strong>{list(correct)}</strong>
        </p>
      )}
      {legend.size > 0 && (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-1 tabular-nums @md:grid-cols-2">
          {[...legend].map(([id, { label, tone }]) => (
            <li className="flex items-center gap-2" key={id}>
              <Swatch tone={tone} />
              <span className="flex-1">{names.get(id)}</span>
              <span>{label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The same answer from a keyboard. With one area to find, it shows only when it's reached. */
function RegionPicker({
  className,
  picked,
  regions,
  count,
  change,
  disabled,
}: {
  className?: string;
  disabled: boolean;
  picked: string[];
  regions: (Region & { option: string; accessibleName: string })[];
  count: number;
  change: (ids: string[]) => void;
}) {
  const t = useExtracted();
  const format = useFormatNumber();
  const slots = Array.from({ length: count }, (_, i) => i);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {slots.map((index) => {
        const id = picked[index] ?? "";

        const label =
          count === 1
            ? t("Your answer")
            : `${t("Your answer")} ${format(index + 1)}/${format(count)}`;

        return (
          <NativeSelect
            key={index}
            aria-label={label}
            className="w-full"
            disabled={disabled || index > picked.length}
            value={id}
            wrappingValue={regions.find((item) => item.id === id)?.name ?? label}
            onChange={(event) =>
              change(picked.toSpliced(index, 1, event.target.value).filter(Boolean))
            }
          >
            <NativeSelectOption value="">{label}</NativeSelectOption>
            {regions.map((region) => (
              <NativeSelectOption
                key={region.id}
                value={region.id}
                aria-label={region.accessibleName}
                disabled={region.id !== id && picked.includes(region.id)}
              >
                {region.option}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        );
      })}
    </div>
  );
}

function useRegions({ baseMapId }: Props["content"]["fields"]) {
  const locale = useAppLocale();
  const label = useBaseMapLabels();
  const display = new Intl.DisplayNames([locale], { type: "region" });
  const regions = mapRegions(baseMapId);

  const names = new Map(
    regions.map((region) => [region.id, label(region.id, regionName(region, display))]),
  );

  return { names, regions };
}

export function RegionExplain({ content, answer }: Pick<Props, "answer" | "content">) {
  const { names } = useRegions(content.fields);
  const { baseMapId, target } = content.fields;
  const legend = useLegend(target);

  if (!target) {
    return null;
  }

  const {
    readings: { picked, correct },
  } = readRegions({ answer, baseMapId, target });

  return <RegionResult names={names} picked={picked} correct={correct} legend={legend} />;
}

export function RegionPractice({
  answer,
  content,
  drawing,
  labelId,
  missed = false,
  onAnswerChange,
  phase,
  showsDebrief,
  target,
}: Props & { drawing: BaseMapDrawing; target: Target }) {
  const { names, regions } = useRegions(content.fields);
  const { baseMapId } = content.fields;
  const checked = phase === "checked";
  const positions = useRegionPositions();
  const format = useFormatNumber();
  const editable = phase === "answering";
  const answerOnTouch = useAnswerOnTouch({ answer, content, onAnswerChange });

  const {
    readings: { picked, correct },
  } = readRegions({ answer, baseMapId, target });

  const legend = useLegend(target);
  const marked = new Set(checked ? [...correct, ...picked] : picked);

  function change(ids: string[]) {
    answerOnTouch(ids.length > 0 ? { ids, kind: "selection" } : null);
  }

  function tap(svg: SVGSVGElement, point: MapPoint) {
    const id = regionAtTap({ drawing, entries: names, point, svg });

    if (!id) {
      return;
    }

    if (picked.includes(id) && target.count > 1) {
      change(picked.filter((item) => item !== id));
    } else {
      change([...picked.slice(0, target.count - 1), id]);
    }
  }

  function fill({ id }: Region) {
    if (!names.has(id)) {
      return "fill-muted";
    }

    if (!checked) {
      const isWrong = missed && !correct.includes(id);
      const tone = isWrong ? "fill-destructive/40" : "fill-viz-accent";
      return picked.includes(id) ? tone : "fill-foreground/15";
    }

    const tone = legend.get(id)?.tone;

    if (tone) {
      return tone.fill;
    }

    if (correct.includes(id)) {
      return "fill-success/40";
    }

    return picked.includes(id) ? "fill-destructive/20" : "fill-foreground/10";
  }

  return (
    <ActivityCanvas
      labelId={labelId}
      data-bar-anchor={showsDebrief ? "" : undefined}
      className="@container gap-4"
    >
      <MapSurface
        className={cn(
          "w-full",
          showsDebrief && legend.size > 0 ? "max-h-56 @md:max-h-64" : "max-h-96",
        )}
        crop={{ height: drawing.height, width: drawing.width, x: 0, y: 0 }}
        tap={editable ? tap : undefined}
      >
        <MapShapes
          drawing={drawing}
          fill={fill}
          className="stroke-background contrast-more:stroke-foreground"
          insetClassName="stroke-border"
        >
          {drawing.regions
            .filter((region) => marked.has(region.id))
            .map(({ id, path }) => (
              <path
                key={id}
                d={path}
                className={cn(
                  "pointer-events-none fill-none",
                  !checked && (missed ? "stroke-destructive-text" : "stroke-viz-accent"),
                  checked &&
                    (correct.includes(id) ? "stroke-success-text" : "stroke-destructive-text"),
                )}
                strokeDasharray={picked.includes(id) ? undefined : "4 2"}
                strokeWidth={2}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
        </MapShapes>
      </MapSurface>
      {!showsDebrief && (
        <RegionPicker
          className={target.count === 1 ? "sr-only focus-within:not-sr-only" : undefined}
          disabled={!editable}
          count={target.count}
          picked={picked}
          regions={regions.map(({ id, name, position, ordinal }) => {
            const region = names.get(id) ?? name;
            const label = checked ? region : positions(position);
            const option = checked || ordinal === null ? label : `${label} (${format(ordinal)})`;

            return {
              accessibleName: checked ? region : `${option}, ${region}`,
              id,
              name: target.count === 1 ? label : option,
              option,
            };
          })}
          change={change}
        />
      )}
      {showsDebrief && (legend.size > 0 || picked.some((id) => !correct.includes(id))) && (
        <RegionResult names={names} picked={picked} correct={correct} legend={legend} />
      )}
    </ActivityCanvas>
  );
}

export const practice: ActivityPractice<"mapExplorer"> = {
  distance: ({ fields }, answer) =>
    fields.target
      ? fields.target.count - (answer?.kind === "selection" ? answer.ids.length : 0)
      : undefined,
};
