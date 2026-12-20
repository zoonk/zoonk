"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { PencilIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { ChangeSaveError } from "../../_components/save-error";
import { useFormatIsoDate } from "../../_utils/iso-date";
import { LanguageFocusPicker } from "../../language-aim/language-focus";
import { UseDateButton } from "../../plan/notice-day";
import { PurposePicker } from "./purpose-picker";
import { AimRowPicker } from "./understood-aim-picker";
import { CountryRowPicker } from "./understood-country-picker";
import { readEditLimit } from "./understood-edits";
import { RowEditorField, useDateBounds } from "./understood-row-field";
import { SourceLink } from "./understood-source-link";
import { type UnderstoodRow as Row } from "./use-understood-rows";

type EditorType = NonNullable<Row["editable"]>["kind"];

/** Rows whose own picker is their edit button. */
const OWN_PICKER_KINDS = new Set<EditorType>(["aim", "contentCountry", "focus", "purpose"]);

/** One row edits at a time, and the bar's Save submits it. */
export const ROW_EDIT_FORM_ID = "understood-row-edit";

function isWithin({ bounds, date }: { bounds: { max: string; min: string }; date: string }) {
  return date >= bounds.min && date <= bounds.max;
}

function useRowSave(
  onSave: (value: string) => Promise<boolean>,
  startSaving: React.TransitionStartFunction,
  onSaved?: () => void,
) {
  const [failed, setFailed] = useState(false);

  const save = (value: string) =>
    startSaving(async () => {
      setFailed(false);
      const { data: saved } = await safeAsync(() => untilNavigation(onSave(value)));

      if (saved === LEFT) {
        return;
      }

      setFailed(!saved);

      if (saved) {
        onSaved?.();
      }
    });

  return { failed, save };
}

function RowEditor({
  country,
  defaultValue,
  label,
  maxLength,
  onCancel,
  onSave,
  script,
  startSaving,
  timeZone,
  type,
}: {
  country: Row["country"];
  defaultValue: string;
  label: string;
  maxLength: number;
  script: Row["script"];
  onCancel: () => void;
  /** False when it couldn't be saved, which keeps the editor open. */
  onSave: (value: string) => Promise<boolean>;
  /** The screen's, so the bar's Save shows the save. */
  startSaving: React.TransitionStartFunction;
  timeZone: string;
  type: EditorType;
}) {
  const [value, setValue] = useState(defaultValue);
  const { failed, save } = useRowSave(onSave, startSaving, onCancel);

  return (
    <form
      className="flex flex-col gap-2"
      id={ROW_EDIT_FORM_ID}
      onSubmit={(event) => {
        event.preventDefault();

        if (!value.trim() && !country) {
          return;
        }

        if ((script || type === "text") && value.trim() === defaultValue) {
          onCancel();
          return;
        }

        save(value.trim());
      }}
    >
      <RowEditorField
        country={country}
        label={label}
        maxLength={maxLength}
        onCancel={onCancel}
        onChange={setValue}
        script={script}
        timeZone={timeZone}
        type={type}
        value={value}
      />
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
  const [isSaving, startSaving] = useTransition();
  const { failed, save } = useRowSave(onSave, startSaving);
  const bounds = useDateBounds(timeZone);

  if (!isWithin({ bounds, date })) {
    return null;
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
      <UseDateButton busy={isSaving} onUse={() => save(date)} />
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
  const [isSaving, startSaving] = useTransition();
  const { failed, save } = useRowSave(onSave, startSaving);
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
          onClick={() => save(date)}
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
        <span
          className={cn(
            "flex text-xs",
            row.warning
              ? "text-warning-text items-start gap-1.5"
              : "text-muted-foreground flex-wrap items-center gap-x-2 gap-y-0.5",
          )}
        >
          {row.warning && <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />}
          {row.note}
          {row.note && row.source && <span aria-hidden="true">{" · "}</span>}
          {row.source && <SourceLink source={row.source} />}
        </span>
      )}
    </>
  );
}

export function UnderstoodFactItem({ children, row }: { children?: React.ReactNode; row: Row }) {
  return (
    <li className={FACT_ROW_CLASS}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:contents">
        <span className={LABEL_CLASS}>{row.label}</span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <RowFact row={row} />
        </div>
      </div>
      {children}
    </li>
  );
}

function RowOwnPicker({ onSave, row }: { onSave: (value: string) => Promise<boolean>; row: Row }) {
  const kind = row.editable?.kind;

  if (kind === "purpose") {
    return <PurposePicker value={row.purpose ?? null} onSave={onSave} label={row.label} />;
  }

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
              maxLength={readEditLimit(row.editable)}
              script={row.script}
              onCancel={() => onEdit(false)}
              onSave={onSave}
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
