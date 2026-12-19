"use client";

import { type ActivityReadings } from "@zoonk/core/library/activities/activity-schemas";
import { getActivityTemplate } from "@zoonk/core/library/activities/activity-templates";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { ProgressIndicator, ProgressRoot, ProgressTrack } from "@zoonk/ui/components/progress";
import { useExtracted, useFormatter } from "next-intl";
import { usePlayerInteractionState } from "../../player-context";
import { ActivityBarAction } from "../_components/activity-bar-action";
import { ActivityCanvas } from "../_components/activity-canvas";
import { ActivityStepper } from "../_components/activity-stepper";
import { controlAnswer, controlPositions } from "../_utils/practice-controls";
import { type ActivityRendererProps } from "../activity-renderer";

type Props = ActivityRendererProps<"board">;
type Fields = Props["content"]["fields"];
type Reading = Extract<ActivityReadings, { kind: "board" }>;
type Card = { label: string; progress?: number };

function Cards({ cards }: { cards: Card[] }) {
  const locale = useAppLocale();

  return (
    <ul className="flex flex-col gap-2">
      {cards.map(({ label, progress }) => (
        <li
          key={label}
          className="bg-muted flex min-h-10 flex-col justify-center gap-1 rounded-xl px-2 py-1.5 text-sm wrap-anywhere"
        >
          {label}
          {progress !== undefined && progress > 0 && progress < 1 && (
            <ProgressRoot locale={locale} value={progress} max={1} aria-label={label}>
              <ProgressTrack className="bg-muted-foreground/20 h-1">
                <ProgressIndicator className="bg-foreground/70" />
              </ProgressTrack>
            </ProgressRoot>
          )}
        </li>
      ))}
    </ul>
  );
}

function Result({ fields, runs }: { fields: Fields; runs: Reading["runs"] }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <dl className="grid grid-cols-2 gap-3 border-t pt-3">
      {runs.map(({ limit, done }) => (
        <div key={limit} className="flex flex-col gap-2">
          <dt className="text-muted-foreground text-sm wrap-anywhere">
            {limit === fields.cards.length
              ? t("No limit")
              : t("Limit of {count}", { count: format.number(limit) })}
          </dt>
          <dd className="flex flex-col gap-3">
            <BigQuantity>{format.number(done.length)}</BigQuantity>
            <Cards cards={fields.cards.filter((_, index) => done.includes(index))} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Columns({
  fields,
  reading,
  preview,
}: {
  fields: Fields;
  reading: Reading;
  preview: boolean;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const { columns } = fields;

  const cards = fields.cards.map(({ label }, index) => ({
    label,
    progress: reading.progress[index] ?? 0,
  }));

  const stages = [
    { items: cards.filter(({ progress }) => progress === 0), label: columns.waiting },
    { items: cards.filter(({ progress }) => progress > 0 && progress < 1), label: columns.active },
    { items: cards.filter(({ progress }) => progress === 1), label: columns.done },
  ];

  return (
    <div aria-live="polite" aria-atomic="true" className="flex flex-col gap-3">
      {!preview && (
        <p className="text-muted-foreground text-sm">
          {t("Day {day} of {days}", {
            day: format.number(reading.day),
            days: format.number(fields.days),
          })}
        </p>
      )}
      <dl className="grid grid-cols-3 grid-rows-[auto_1fr] gap-2">
        {stages.map(({ label, items }) => (
          <div className="row-span-2 grid grid-rows-subgrid" key={label}>
            <dt className="text-muted-foreground flex items-end justify-between gap-1 border-b pb-2 text-sm wrap-anywhere">
              {label}
              <span className="text-foreground font-mono">{format.number(items.length)}</span>
            </dt>
            <dd style={{ minHeight: `calc(${cards.length} * 3rem - 0.5rem)` }}>
              <Cards cards={items} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function BoardActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
  preview = false,
}: Props) {
  const t = useExtracted();
  const format = useFormatter();
  const active = usePlayerInteractionState() === "active";
  const { fields } = content;
  const { low, high } = fields.limits;
  const tool = getActivityTemplate("board");
  const initial = { day: 0, limit: high };
  const state = tool?.read(fields, controlPositions(answer)) ?? tool?.read(fields, initial);

  if (state?.readings.kind !== "board") {
    return null;
  }

  const { readings, complete } = state;
  const { day, limit, runs } = readings;
  const label = t("Limit in “{column}”", { column: fields.columns.active });
  const value = limit === fields.cards.length ? t("No limit") : format.number(limit);
  const canChange = day === 0 || (complete && runs.length === 1);

  function changeLimit() {
    if (day === 0 && runs[0]) {
      onAnswerChange(controlAnswer({ day: fields.days, limit: runs[0].limit }));
      return;
    }

    onAnswerChange(
      controlAnswer({
        day: 0,
        limit: limit === high ? low : high,
        ...(complete && { previous: limit }),
      }),
    );
  }

  function advance() {
    onAnswerChange(
      controlAnswer({ day: day + 1, limit, ...(runs[0] && { previous: runs[0].limit }) }),
    );
  }

  return (
    <ActivityCanvas className="gap-4 bg-transparent p-0 tabular-nums" labelId={labelId}>
      {phase === "checked" ? (
        <Result fields={fields} runs={runs} />
      ) : (
        <>
          <Columns fields={fields} reading={readings} preview={preview} />
          {!preview && (
            <div className="flex min-h-15 flex-wrap items-center justify-between gap-2 border-y py-2 text-sm">
              <span className="wrap-anywhere">{label}</span>
              <ActivityStepper
                label={label}
                decrease={canChange && limit === high ? changeLimit : undefined}
                increase={canChange && limit === low ? changeLimit : undefined}
              >
                {value}
              </ActivityStepper>
            </div>
          )}
          {!preview && !complete && active && (
            <ActivityBarAction onPress={advance}>{t("Advance one day")}</ActivityBarAction>
          )}
        </>
      )}
    </ActivityCanvas>
  );
}
