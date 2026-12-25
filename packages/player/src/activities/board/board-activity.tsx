"use client";
import { type ActivityReadings } from "@zoonk/core/library/activities/activity-readings";
import { getActivityTemplate } from "@zoonk/core/library/activities/activity-templates";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted, useFormatter } from "next-intl";
import { useRef } from "react";
import { flushSync } from "react-dom";
import { z } from "zod";
import { usePlayerInteractionState } from "../../player-context";
import { ActivityBarAction } from "../_components/activity-bar-action";
import { ActivityCanvas } from "../_components/activity-canvas";
import { ActivityStepper } from "../_components/activity-stepper";
import { controlAnswer, controlPositions } from "../_utils/practice-controls";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { type Card, Cards, Columns, useBoardFit } from "./board-columns";

type Props = ActivityRendererProps<"board">;
type Fields = Props["content"]["fields"];
type Placement = Extract<Fields, { mode: "place" }>;
type Simulation = Exclude<Fields, Placement>;
type Reading = Extract<ActivityReadings, { kind: "board" }>;
const stages = ["waiting", "active", "done"] as const;
type Stage = (typeof stages)[number];
const pickedCard = z.number().nullable();

export function PlacementCorrections({ answer, content }: Pick<Props, "answer" | "content">) {
  const { fields } = content;

  if (!("mode" in fields)) {
    return null;
  }

  const pairs = answer?.kind === "assignment" ? answer.pairs : {};

  return (
    <div className="flex flex-col gap-3 wrap-anywhere">
      {fields.cards.map(({ label, accepts, reason }, index) =>
        accepts.some((key) => key === pairs[index]) ? null : (
          <p className="text-sm" key={label}>
            <strong>
              {label}
              {" → "}
              {accepts.map((key) => fields.columns[key]).join(" / ")}
            </strong>{" "}
            {reason}
          </p>
        ),
      )}
    </div>
  );
}

function PlacementBoard({
  fields,
  content,
  showsDebrief,
  answer,
  phase,
  preview,
  onAnswerChange,
  labelId,
}: Props & { fields: Placement }) {
  const [picked, pick] = usePracticeState("picked", pickedCard, null);
  const active = usePlayerInteractionState() === "active";
  const board = useRef<HTMLDivElement>(null);
  const checked = phase === "checked";
  const editable = !checked && !preview && active;
  const pairs = answer?.kind === "assignment" ? answer.pairs : {};
  const selected = editable && picked !== null ? fields.cards[picked] : undefined;

  function choose(index: number) {
    flushSync(() => pick(index === picked ? null : index));
    board.current?.querySelector<HTMLButtonElement>("dt button")?.focus();
  }

  function move(stage: Stage) {
    if (picked === null) {
      return;
    }

    flushSync(() => {
      onAnswerChange({ kind: "assignment", pairs: { ...pairs, [picked]: stage } });
      pick(null);
    });

    (
      board.current?.querySelector<HTMLButtonElement>("[data-tray] button") ??
      board.current?.querySelector<HTMLButtonElement>("dd button")
    )?.focus();
  }

  function cardAt(index: number, stage?: Stage): Card {
    const card = fields.cards[index];

    return {
      correct: checked && stage ? card?.accepts.includes(stage) : undefined,
      label: card?.label ?? "",
      pick: editable ? () => choose(index) : undefined,
      placed: stage !== undefined,
      selected: index === picked,
      state: stage ? undefined : card?.state,
    };
  }

  const groups = stages.map((stage) => ({
    items: fields.cards.flatMap((_, index) =>
      pairs[index] === stage ? [cardAt(index, stage)] : [],
    ),
    label: fields.columns[stage],
    place: selected ? () => move(stage) : undefined,
  }));

  const tray = fields.cards.flatMap((_, index) => (pairs[index] ? [] : [cardAt(index)]));

  return (
    <div ref={board} className="flex flex-col gap-3 wrap-anywhere" aria-live="polite">
      <ActivityCanvas className="bg-transparent p-0 tabular-nums" labelId={labelId}>
        <Columns groups={groups} labels={fields.cards.map((card) => card.label)} marked />
        {selected && picked !== null && pairs[picked] && (
          <p className="text-muted-foreground text-sm">{selected.state}</p>
        )}
        {tray.length > 0 && (
          <div data-tray="">
            <Cards cards={tray} />
          </div>
        )}
      </ActivityCanvas>
      {showsDebrief && <PlacementCorrections content={content} answer={answer} />}
    </div>
  );
}

function Result({ fields, runs }: { fields: Simulation; runs: Reading["runs"] }) {
  const t = useExtracted();
  const format = useFormatter();

  const titles = runs.map(({ limit }) =>
    limit === fields.cards.length
      ? t("No limit")
      : t("Limit of {count}", { count: format.number(limit) }),
  );

  const { ref, stacked } = useBoardFit({
    columns: 2,
    gap: 0.75,
    headings: titles,
    labels: fields.cards.map((card) => card.label),
  });

  return (
    <div className="text-sm" ref={ref}>
      <dl className={cn("grid gap-3", stacked ? "grid-cols-1 gap-4" : "grid-cols-2")}>
        {runs.map(({ limit, done }, index) => (
          <div key={limit} className="flex flex-col gap-2">
            <dt className="text-muted-foreground text-sm wrap-anywhere">{titles[index]}</dt>
            <dd className="flex flex-col gap-3">
              <BigQuantity>{format.number(done.length)}</BigQuantity>
              <Cards cards={fields.cards.filter((_, cardIndex) => done.includes(cardIndex))} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function RunColumns({ fields, reading }: { fields: Simulation; reading: Reading }) {
  const t = useExtracted();
  const format = useFormatter();
  const { columns } = fields;

  const cards = fields.cards.map(({ label }, index) => ({
    label,
    progress: reading.progress[index] ?? 0,
  }));

  const groups = [
    { items: cards.filter(({ progress }) => progress === 0), label: columns.waiting },
    { items: cards.filter(({ progress }) => progress > 0 && progress < 1), label: columns.active },
    { items: cards.filter(({ progress }) => progress === 1), label: columns.done },
  ];

  return (
    <div aria-live="polite" aria-atomic="true" className="flex flex-col gap-3">
      <p className="text-muted-foreground text-sm">
        {t("Day {day} of {days}", {
          day: format.number(reading.day),
          days: format.number(fields.days),
        })}
      </p>
      <Columns
        groups={groups}
        height={`calc(${cards.length} * 3rem - 0.5rem)`}
        labels={cards.map((card) => card.label)}
      />
    </div>
  );
}

/** The screen's one main action, unless the board is only there to play with. */
function AdvanceDay({
  isDone,
  isFree,
  onPress,
}: {
  isDone: boolean;
  isFree: boolean;
  onPress: () => void;
}) {
  const t = useExtracted();

  if (isFree) {
    return (
      <Button className="self-start" disabled={isDone} onClick={onPress} variant="outline">
        {t("Advance one day")}
      </Button>
    );
  }

  return !isDone && <ActivityBarAction onPress={onPress}>{t("Advance one day")}</ActivityBarAction>;
}

export function BoardActivity(props: Props) {
  const { answer, content, labelId, onAnswerChange, phase, preview = false } = props;
  const t = useExtracted();
  const format = useFormatter();
  const active = usePlayerInteractionState() === "active";
  const { fields } = content;

  if ("mode" in fields) {
    return <PlacementBoard {...props} fields={fields} />;
  }

  const { low, high } = fields.limits;
  const { days } = fields;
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
      onAnswerChange(controlAnswer({ day: days, limit: runs[0].limit }));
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
          <RunColumns fields={fields} reading={readings} />
          {!preview && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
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
          {!preview && active && (
            <AdvanceDay isDone={complete} isFree={phase === "explore"} onPress={advance} />
          )}
        </>
      )}
    </ActivityCanvas>
  );
}
