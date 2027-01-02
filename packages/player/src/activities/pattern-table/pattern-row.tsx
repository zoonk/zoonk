"use client";

import { FeedbackLine } from "@zoonk/learn/_components/feedback-line";
import { cn } from "@zoonk/ui/lib/utils";
import { isRightToLeft } from "@zoonk/utils/right-to-left";
import { useExtracted } from "next-intl";
import { ACTIVITY_HELD_CLASS, ACTIVITY_LINE_CLASS } from "../_components/activity-canvas";
import { keepArrowKeys } from "../_utils/keep-arrow-keys";
import { type ActivityRendererProps } from "../activity-renderer";
import { blankStem, splitForm } from "./pattern-cells";

type PatternRowData = ActivityRendererProps<"patternTable">["content"]["fields"]["rows"][number];

function Form({ form, stem }: { form: string; stem: string }) {
  const parts = splitForm(form, stem);

  return (
    <>
      {parts.stem}
      <b className="text-viz-accent font-semibold">{parts.ending}</b>
    </>
  );
}

function CheckedBlank({
  chosen,
  expected,
  stem,
}: {
  chosen: string | null;
  expected: string | null;
  stem: string;
}) {
  const isRight = chosen !== null && chosen === expected;

  return (
    <span className="flex w-0 min-w-full flex-wrap items-baseline gap-x-2 leading-5">
      <span className={cn(isRight ? "text-success-text" : "text-destructive-text line-through")}>
        {stem}
        <b className="font-semibold">{chosen ?? ""}</b>
      </span>

      {!isRight && expected && (
        <span className="text-success-text">
          <FeedbackLine kind="correctAnswer">
            {stem}
            <b className="font-semibold">{expected}</b>
          </FeedbackLine>
        </span>
      )}
    </span>
  );
}

function OpenBlank({
  chosen,
  isActive,
  label,
  onSelect,
  stem,
}: {
  chosen: string | null;
  isActive: boolean;
  label: string;
  onSelect: () => void;
  stem: string;
}) {
  const t = useExtracted();

  return (
    <button
      aria-label={t("{person}: {word}, choose the ending", {
        person: label,
        word: `${stem}${chosen ?? "…"}`,
      })}
      aria-pressed={isActive}
      className={cn(
        "-ml-2 flex h-11 min-w-24 items-center rounded-xl border pl-1.75 text-left outline-none select-none",
        "focus-visible:ring-ring/50 focus-visible:ring-[3px]",
        ACTIVITY_HELD_CLASS,
        isActive ? cn(ACTIVITY_LINE_CLASS.active, "bg-background") : "border-transparent",
      )}
      onClick={onSelect}
      onKeyDown={keepArrowKeys}
      type="button"
    >
      <span
        className={chosen ? undefined : "flex items-center"}
        dir={isRightToLeft(stem) ? "rtl" : undefined}
      >
        {stem}
        {chosen ? (
          <b className="text-viz-accent font-semibold">{chosen}</b>
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              "ms-0.5 inline-block h-5 w-9 border-b-2",
              isActive
                ? "border-viz-accent bg-viz-accent-soft rounded-t forced-colors:border-current"
                : "border-muted-foreground/50",
            )}
          />
        )}
      </span>
    </button>
  );
}

export function PatternRow({
  choices,
  chosen,
  expected,
  isActive,
  isChecked,
  modelStem,
  newStem,
  onSelect,
  row,
}: {
  choices: readonly string[];
  chosen: string | null;
  expected: string | null;
  isActive: boolean;
  isChecked: boolean;
  modelStem: string;
  newStem: string;
  onSelect: () => void;
  row: PatternRowData;
}) {
  const stem = blankStem(choices, row.answer);

  return (
    <tr>
      <th className="py-2 pr-2 text-left align-middle font-normal" scope="row">
        <span className="block font-medium">{row.label}</span>
        {row.labelMeaning && (
          <span className="text-muted-foreground block text-xs">{row.labelMeaning}</span>
        )}
      </th>

      <td className="px-2 py-2 align-middle">
        <Form form={row.model} stem={modelStem} />
      </td>

      <td className={cn("px-2 align-middle", row.blank ? "py-1" : "py-2")}>
        {!row.blank && <Form form={row.answer} stem={newStem} />}

        {/* The checked pair, on one line or two, keeps the open blank's height, so Check moves no row. */}
        {row.blank && isChecked && (
          <div className="flex min-h-11 items-center">
            <CheckedBlank chosen={chosen} expected={expected} stem={stem} />
          </div>
        )}

        {row.blank && !isChecked && (
          <OpenBlank
            chosen={chosen}
            isActive={isActive}
            label={row.label}
            onSelect={onSelect}
            stem={stem}
          />
        )}
      </td>
    </tr>
  );
}
