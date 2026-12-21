"use client";

import { tableAmountText, visibleTable } from "@zoonk/core/library/activities/templates/fill-table";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { useState } from "react";
import { z } from "zod";
import {
  ACTIVITY_BOX_CLASS,
  ACTIVITY_CONTROL_CLASS,
  ActivityCanvas,
} from "../_components/activity-canvas";
import { expectedInteraction } from "../_utils/activity-expected";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { Amount, Choice } from "./table-cell";

type Props = ActivityRendererProps<"fillTable">;
type View = NonNullable<ReturnType<typeof visibleTable>>;
type Piece = View["facts"][number];

function minor(text: string) {
  const parts = /^(?<sign>-?)(?<whole>\d{1,7})(?:[.,](?<decimal>\d{0,2}))?$/u.exec(
    text.trim(),
  )?.groups;

  if (!parts) {
    return;
  }

  return String(Number(`${parts.sign}${parts.whole}${(parts.decimal ?? "").padEnd(2, "0")}`));
}

export function FillTableActivity(props: Props) {
  const locale = useAppLocale();
  const view = visibleTable(props.content.fields, locale);
  return view ? <Table {...props} view={view} /> : null;
}

function useTable({
  view,
  answer,
  expected,
  phase,
  preview,
  onAnswerChange,
}: Props & { view: View }) {
  const locale = useAppLocale();

  const pairs = answer?.kind === "assignment" ? answer.pairs : {};
  const checked = phase === "checked";
  const target = expectedInteraction(expected, "assignment")?.pairs;
  const locked = checked || preview;
  const { facts, extras, grid } = view;
  const pieces = [...facts, ...extras];
  const slots = grid.flat();
  const [selected, setSelected] = useState<string>();
  const active = selected ?? slots.find((cell) => cell.id && !cell.unit && !pairs[cell.id])?.id;
  const amount = slots.find((cell) => cell.unit)?.id;

  const [text, setText] = usePracticeState("amount", z.string(), () =>
    tableAmountText(amount ? pairs[amount] : undefined, locale),
  );

  function update(id: string, value?: string) {
    const next =
      value === undefined
        ? Object.fromEntries(Object.entries(pairs).filter(([key]) => key !== id))
        : { ...pairs, [id]: value };

    onAnswerChange({ kind: "assignment", pairs: next });
  }

  function piece(item: Piece) {
    const id = item.id;

    if (!id) {
      return <strong className="tabular-nums">{item.text}</strong>;
    }

    const used = Object.values(pairs).includes(id);

    return (
      <button
        key={id}
        type="button"
        disabled={locked || used || !active}
        onClick={() => {
          if (active) {
            update(active, id);
          }

          setSelected(undefined);
        }}
        className={cn(
          ACTIVITY_CONTROL_CLASS,
          "min-w-0 flex-1 px-1 text-center font-medium wrap-anywhere tabular-nums",
          used && "text-muted-foreground",
          !checked && !used ? ACTIVITY_BOX_CLASS : "border border-transparent",
        )}
      >
        {item.text}
      </button>
    );
  }

  function slot(cell: View["grid"][number][number], row: number, column: number) {
    const { id, unit } = cell;
    const position = `${"ABC"[column]}${row + 1}`;

    if (!id) {
      return (
        <span
          key={position}
          className="min-w-0 flex-1 py-1 text-center font-semibold wrap-anywhere"
        >
          {cell.text}
        </span>
      );
    }

    const value = pairs[id];

    const shown = pieces.find((item) => item.id && item.id === value)?.text;
    const right = checked && target ? target[id] === value : undefined;

    const label = [
      position,
      grid
        .slice(0, row)
        .toReversed()
        .find((line) => line[column]?.text)?.[column]?.text,
    ]
      .filter(Boolean)
      .join(" · ");

    if (unit) {
      return (
        <Amount
          key={id}
          unit={unit}
          label={label}
          right={right}
          locked={Boolean(locked)}
          text={checked ? tableAmountText(value, locale) : text}
          change={(next) => {
            setText(next);
            update(id, minor(next));
          }}
        />
      );
    }

    return (
      <Choice
        key={id}
        label={label}
        shown={shown}
        current={!locked && active === id}
        locked={Boolean(locked)}
        right={right}
        pick={() => {
          setSelected(id);

          if (value) {
            update(id);
          }
        }}
      />
    );
  }

  return { piece, slot };
}

function Table(props: Props & { view: View }) {
  const { piece, slot } = useTable(props);
  const { view, labelId } = props;
  const { facts, extras, grid, spreadsheet } = view;
  const receipt = view.arrangement === "receipt";
  const paired = view.arrangement === "pairs";
  const grouped = view.arrangement === "bills" && facts.filter((fact) => fact.id);

  return (
    <ActivityCanvas labelId={labelId} className="gap-4 text-sm">
      {view.title && !receipt && <strong>{view.title}</strong>}
      <div className="flex flex-col gap-2">
        {receipt && (
          <>
            <div className="flex items-center gap-2 px-2">
              <span className="flex-1">{facts[0]?.label}</span>
              {facts[0] && piece(facts[0])}
            </div>
            <div className="bg-background flex flex-col gap-1 rounded-xl p-2">
              {facts.slice(1).map((fact) => (
                <div key={fact.id ?? fact.label} className="flex items-center gap-2">
                  <span className={cn("flex-2 wrap-anywhere", !fact.label && "font-semibold")}>
                    {fact.label || view.title}
                  </span>
                  {piece(fact)}
                </div>
              ))}
            </div>
          </>
        )}
        {!receipt &&
          facts.map((fact, i) => {
            if ((paired && i % 2 === 1) || (grouped && fact.id)) {
              return null;
            }

            const next = paired && facts[i + 1];

            return (
              <div key={fact.id ?? fact.label} className="flex items-center gap-2">
                <span className={paired ? "w-1/5" : "min-w-0 flex-1"}>{fact.label}</span>
                {piece(fact)}
                {next && piece(next)}
              </div>
            );
          })}
        {grouped && (
          <div className="flex flex-wrap gap-2">
            {grouped.map((fact) => (
              <div key={fact.id} className="flex min-w-20 flex-1 flex-col gap-1 text-center">
                {fact.label}
                {piece(fact)}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {spreadsheet && (
          <div className="text-muted-foreground flex gap-2 ps-6 text-center font-mono text-xs">
            {grid[0]?.map((_, i) => (
              <span key={"ABC"[i]} className="flex-1">
                {"ABC"[i]}
              </span>
            ))}
          </div>
        )}
        {grid.map((line, rowIndex) => (
          <div key={line.map((cell) => cell.id ?? cell.text).join(":")} className="flex gap-2">
            {spreadsheet && (
              <span className="text-muted-foreground w-4 self-center text-center font-mono text-xs">
                {rowIndex + 1}
              </span>
            )}
            {line.map((cell, i) => slot(cell, rowIndex, i))}
          </div>
        ))}
      </div>
      {extras.length > 0 && <div className="flex gap-2">{extras.map((item) => piece(item))}</div>}
    </ActivityCanvas>
  );
}
