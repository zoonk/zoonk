"use client";
import { getActivityTemplate } from "@zoonk/core/library/activities/activity-templates";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { ActivityCanvas } from "../_components/activity-canvas";
import { controlAnswer, controlPositions } from "../_utils/practice-controls";
import { type ActivityRendererProps } from "../activity-renderer";

type Props = ActivityRendererProps<"sheet">;
type Row = Props["content"]["fields"]["rows"][number];

function Amount({
  label,
  amount,
  muted,
}: {
  label: string;
  amount: React.ReactNode;
  muted?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2",
        muted && "text-muted-foreground",
      )}
    >
      <dt className="min-w-0 flex-1 wrap-anywhere">{label}</dt>
      <dd className="max-w-full wrap-anywhere">{amount}</dd>
    </div>
  );
}

function AmountControl({
  row,
  value,
  format,
  change,
}: {
  row: Row;
  value: number;
  format: (value: number) => string;
  change: (value: number) => void;
}) {
  const t = useExtracted();
  const { edit, label } = row;

  if (!edit) {
    return format(value);
  }

  const move = (delta: number) => change(Number((value + delta).toFixed(2)));

  return (
    <div className="flex items-center rounded-xl border">
      <Button
        aria-label={t("Decrease {label}", { label })}
        disabled={value <= edit.min}
        icon={<MinusIcon />}
        size="icon"
        variant="ghost"
        onClick={() => move(-edit.step)}
      />
      <output aria-label={label} className="min-w-20 px-1 text-center font-medium">
        {format(value)}
      </output>
      <Button
        aria-label={t("Increase {label}", { label })}
        disabled={value >= edit.max}
        icon={<PlusIcon />}
        size="icon"
        variant="ghost"
        onClick={() => move(edit.step)}
      />
    </div>
  );
}

function Allocation({
  rows,
  inputs,
  total,
  remainder,
  format,
}: {
  rows: Row[];
  inputs: Record<string, number>;
  total: number;
  remainder: number;
  format: (value: number) => string;
}) {
  const t = useExtracted();
  const over = Math.max(0, -remainder);
  const assigned = Object.values(inputs).reduce((sum, value) => sum + value, 0);

  function part(row: Row) {
    const amount = inputs[row.id] ?? row.initial;
    const share = row.edit && assigned > 0 ? (amount * (assigned - over)) / assigned : amount;

    return (
      share > 0 && (
        <span
          key={row.id}
          className={cn("rounded", row.edit ? "bg-foreground/65" : "bg-muted-foreground/20")}
          style={{ flex: share }}
        />
      )
    );
  }

  return (
    <div
      className="flex h-6 gap-0.5"
      role="img"
      aria-label={t("{used} of {total} allocated", {
        total: format(total + remainder),
        used: format(total),
      })}
    >
      {rows.map((row) => part(row))}
      {remainder > 0 && (
        <span
          className="border-muted-foreground/60 rounded border border-dashed"
          style={{ flex: remainder }}
        />
      )}
      {over > 0 && <span className="bg-viz-highlight rounded" style={{ flex: over }} />}
    </div>
  );
}

export function SheetActivity({ answer, content, labelId, onAnswerChange, phase, preview }: Props) {
  const t = useExtracted();
  const formatter = useFormatter();
  const { fields } = content;
  const { rows, unit } = fields;

  const format = (value: number) =>
    formatter.number(value, {
      ...(unit !== "number" && { currency: unit, style: "currency" }),
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    });

  const editable = rows.filter((row) => row.edit);
  const saved = controlPositions(answer);

  const inputs: Record<string, number> = Object.fromEntries(
    editable.map((row) => [row.id, saved[row.id] ?? row.initial]),
  );

  const state = getActivityTemplate("sheet")?.read(fields, inputs);

  if (state?.readings.kind !== "sheet") {
    return null;
  }

  const { remainder, total, derived } = state.readings;
  const checked = phase === "checked";

  const status = () => {
    if (remainder < 0) {
      return t("You’re {amount} over the total.", { amount: format(-remainder) });
    }

    if (remainder > 0) {
      return t("{amount} left to allocate.", { amount: format(remainder) });
    }

    return t("You’ve allocated the full amount.");
  };

  function change(id: string, value: number) {
    onAnswerChange(controlAnswer({ ...inputs, [id]: value }));
  }

  function line(row: Row) {
    const value = inputs[row.id] ?? row.initial;

    const amount =
      row.edit && !checked && !preview ? (
        <AmountControl
          row={row}
          value={value}
          format={format}
          change={(next) => change(row.id, next)}
        />
      ) : (
        format(value)
      );

    return <Amount key={row.id} label={row.label} amount={amount} muted={!row.edit} />;
  }

  const bar = (
    <Allocation rows={rows} inputs={inputs} total={total} remainder={remainder} format={format} />
  );

  return (
    <ActivityCanvas className="gap-5 bg-transparent p-0 tabular-nums" labelId={labelId}>
      {checked && bar}
      <dl className="divide-y border-y">
        {preview && <Amount label={t("Total")} amount={format(fields.total)} />}
        {rows.filter((row) => !preview || !row.edit || row.initial !== 0).map((row) => line(row))}
        {preview && <Amount label={t("Left to allocate")} amount={format(remainder)} />}
        {checked &&
          derived.map(({ label, value }, index) => (
            <Amount
              key={`${fields.derived?.[index]?.row}-${label}`}
              label={label}
              amount={format(value)}
              muted
            />
          ))}
      </dl>
      {!preview && !checked && bar}
      {!preview && (!checked || remainder !== 0) && (
        <p role="status" className="font-medium">
          {status()}
        </p>
      )}
    </ActivityCanvas>
  );
}
