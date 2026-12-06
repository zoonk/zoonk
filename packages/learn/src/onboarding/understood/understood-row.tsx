"use client";

import { getTargetDateBounds } from "@zoonk/core/plans/target-date-range";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { ChangeSaveError } from "../../_components/save-error";
import { useFormatIsoDate, useTodayInZone } from "../../_utils/iso-date";
import { LanguageFocusPicker } from "../../language-aim/language-focus";
import { CountryField } from "../../language-variety/country-field";
import { UseDateButton } from "../../plan/notice-day";
import { AimRowPicker } from "./understood-aim-picker";
import { CountryRowPicker } from "./understood-country-picker";
import { SourceLink } from "./understood-source-link";
import { type UnderstoodRow as Row } from "./use-understood-rows";

type EditorType = NonNullable<Row["editable"]>["kind"];

/** Rows whose own picker is their edit button. */
const OWN_PICKER_KINDS = new Set<EditorType>(["aim", "contentCountry", "focus"]);

/** One row edits at a time, and the bar's Save submits it. */
export const ROW_EDIT_FORM_ID = "understood-row-edit";

/** The deadlines a fix can save, counted from when the editor or button appeared. */
function useDateBounds(timeZone: string) {
  return getTargetDateBounds(useTodayInZone(timeZone));
}

function isWithin({ bounds, date }: { bounds: { max: string; min: string }; date: string }) {
  return date >= bounds.min && date <= bounds.max;
}

function RowEditor({
  country,
  defaultValue,
  label,
  onCancel,
  onSave,
  startSaving,
  timeZone,
  type,
}: {
  country: Row["country"];
  defaultValue: string;
  label: string;
  onCancel: () => void;
  /** False when it couldn't be saved, which keeps the editor open. */
  onSave: (value: string) => Promise<boolean>;
  /** The screen's, so the bar's Save shows the save. */
  startSaving: React.TransitionStartFunction;
  timeZone: string;
  type: EditorType;
}) {
  const bounds = useDateBounds(timeZone);
  const inputId = useId();
  const [value, setValue] = useState(defaultValue);
  const [failed, setFailed] = useState(false);

  return (
    <form
      className="flex flex-col gap-2"
      id={ROW_EDIT_FORM_ID}
      onSubmit={(event) => {
        event.preventDefault();

        if (!value.trim() && !country) {
          return;
        }

        startSaving(async () => {
          setFailed(false);
          const { data: saved } = await safeAsync(() => onSave(value.trim()));
          setFailed(!saved);
        });
      }}
    >
      <label className="sr-only" htmlFor={inputId}>
        {label}
      </label>
      {country ? (
        <CountryField
          autoFocus
          choices={country.choices}
          id={inputId}
          language={country.language}
          onChange={(region) => setValue(region ?? "")}
          onKeyDown={(event) => event.key === "Escape" && onCancel()}
          value={value || null}
        />
      ) : (
        <Input
          autoFocus
          id={inputId}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => event.key === "Escape" && onCancel()}
          type={type}
          value={value}
          {...(type === "date" ? bounds : {})}
        />
      )}
      {failed && <ChangeSaveError />}
    </form>
  );
}

function SuggestedDate({
  date,
  onSave,
  timeZone,
}: {
  date: string;
  onSave: (value: string) => Promise<boolean>;
  timeZone: string;
}) {
  const [failed, setFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const bounds = useDateBounds(timeZone);

  if (!isWithin({ bounds, date })) {
    return null;
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
      <UseDateButton
        busy={isSaving}
        onUse={() =>
          startSaving(async () => {
            setFailed(false);
            const { data: saved } = await safeAsync(() => onSave(date));
            setFailed(!saved);
          })
        }
      />
      {failed && <ChangeSaveError />}
    </div>
  );
}

function ChoiceDates({
  dates,
  onSave,
  timeZone,
}: {
  dates: string[];
  onSave: (value: string) => Promise<boolean>;
  timeZone: string;
}) {
  const formatDate = useFormatIsoDate();
  const [failed, setFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const bounds = useDateBounds(timeZone);
  const offered = dates.filter((date) => isWithin({ bounds, date }));

  if (offered.length === 0) {
    return null;
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      {offered.map((date) => (
        <Button
          disabled={isSaving}
          focusableWhenDisabled
          onClick={() =>
            startSaving(async () => {
              setFailed(false);
              const { data: saved } = await safeAsync(() => onSave(date));
              setFailed(!saved);
            })
          }
          key={date}
          size="sm"
          variant="outline"
        >
          {formatDate(date, "row", { year: "always" })}
        </Button>
      ))}
      {failed && <ChangeSaveError />}
    </div>
  );
}

const FACT_ROW_CLASS =
  "group/fact flex items-center gap-3 py-3 sm:grid sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-start";

const LABEL_CLASS = "text-muted-foreground text-compact sm:pt-px";

function RowFact({ row }: { row: Row }) {
  return (
    <>
      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-reading font-medium">{row.value}</span>
        {row.badge && <span className="text-muted-foreground text-xs">{row.badge}</span>}
      </span>

      {(row.note || row.source) && (
        <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          {row.note}
          {row.note && row.source && <span aria-hidden="true">{" · "}</span>}
          {row.source && <SourceLink source={row.source} />}
        </span>
      )}
    </>
  );
}

export function UnderstoodFactItem({ row }: { row: Row }) {
  return (
    <li className={FACT_ROW_CLASS}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:contents">
        <span className={LABEL_CLASS}>{row.label}</span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <RowFact row={row} />
        </div>
      </div>
    </li>
  );
}

/** A row whose edit is a list of choices: its button opens them, and a pick saves at once. */
function RowOwnPicker({ onSave, row }: { onSave: (value: string) => Promise<boolean>; row: Row }) {
  const kind = row.editable?.kind;

  if (kind === "aim") {
    return <AimRowPicker onSave={onSave} row={row} />;
  }

  if (kind === "contentCountry") {
    return <CountryRowPicker onSave={onSave} row={row} />;
  }

  return kind === "focus" && row.focus ? (
    <LanguageFocusPicker
      callsRequirePlus={row.focus.callsRequirePlus}
      label={row.label}
      onPick={onSave}
      value={row.focus.value}
    />
  ) : null;
}

export function UnderstoodRowItem({
  editValue,
  editing,
  focusEdit,
  onEdit,
  onSave,
  row,
  startSaving,
  timeZone,
}: {
  editValue: string;
  editing: boolean;
  focusEdit: boolean;
  onEdit: (editing: boolean) => void;
  onSave: (value: string) => Promise<boolean>;
  row: Row;
  startSaving: React.TransitionStartFunction;
  timeZone: string;
}) {
  const t = useExtracted();
  const label = editing ? (row.editLabel ?? row.label) : row.label;
  const inEditor = Boolean(editing && row.editable);

  return (
    <li className={FACT_ROW_CLASS}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:contents">
        <span className={cn(LABEL_CLASS, inEditor && "sm:pt-3")}>{label}</span>

        <div className={cn("flex min-w-0 flex-col gap-0.5", inEditor && "sm:col-span-2")}>
          {editing && row.editable ? (
            <RowEditor
              country={row.country}
              defaultValue={editValue}
              label={label}
              onCancel={() => onEdit(false)}
              onSave={async (value) => {
                const saved = await onSave(value);

                if (saved) {
                  onEdit(false);
                }

                return saved;
              }}
              startSaving={startSaving}
              timeZone={timeZone}
              type={row.editable.kind}
            />
          ) : (
            <RowFact row={row} />
          )}

          {row.suggestedDate && !editing && (
            <SuggestedDate date={row.suggestedDate} onSave={onSave} timeZone={timeZone} />
          )}

          {row.choiceDates && !editing && (
            <ChoiceDates dates={row.choiceDates} onSave={onSave} timeZone={timeZone} />
          )}
        </div>
      </div>

      <RowOwnPicker onSave={onSave} row={row} />

      {row.editable && !OWN_PICKER_KINDS.has(row.editable.kind) && !editing && (
        <Button
          aria-label={t("Edit {field}", { field: row.label })}
          autoFocus={focusEdit}
          className="text-muted-foreground -my-2 shrink-0"
          edge="end"
          onClick={() => onEdit(true)}
          size="icon"
          variant="ghost"
        >
          <PencilIcon aria-hidden="true" />
        </Button>
      )}
    </li>
  );
}
