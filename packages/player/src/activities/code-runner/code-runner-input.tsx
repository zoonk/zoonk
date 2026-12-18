"use client";

import { type ActivityHint } from "@zoonk/core/library/activities/hints/activity-hint-contract";
import {
  CODE_EDITOR_TEXT,
  CODE_FOCUS_CLASS,
  EDITABLE_CODE_CLASS,
} from "@zoonk/learn/code/code-listing";
import { Button } from "@zoonk/ui/components/button";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { Check, Circle, Undo2 } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { CODE_INPUT_TEXT } from "../_components/activity-code";

/**
 * The lines the program reads, one per row, which Run feeds to it, outlined like a code line the
 * learner edits. The header holds Reset input's room, so nothing moves when it comes and goes.
 */
export function CodeRunnerInput({
  focus,
  isEdited,
  isLocked,
  marks,
  onChange,
  onReset,
  value,
}: {
  focus: ActivityHint["focus"];
  isEdited: boolean;
  isLocked: boolean;
  marks: { readLines: number | null; count: number } | null;
  onChange: (value: string) => void;
  onReset: () => void;
  value: string;
}) {
  const t = useExtracted();
  const id = useId();
  const kept = useKeptTyping({ value });
  const lines = value.split("\n");
  const lineCount = lines.length;

  return (
    <div
      className={cn(ACTIVITY_BOX_CLASS, "flex flex-col gap-1 px-3 pt-1 pb-3")}
      data-slot="code-runner-input"
    >
      <div className="flex min-h-7.5 items-center justify-between gap-3">
        <label className="text-muted-foreground text-xs font-medium" htmlFor={id}>
          {t("Input")}
        </label>

        {isEdited && !isLocked && (
          <Button edge="end" onClick={onReset} size="sm" variant="ghost">
            <Undo2 aria-hidden="true" />
            {t("Reset input")}
          </Button>
        )}
      </div>

      <div className={cn(marks && "pe-6")}>
        <div
          className={cn(
            "relative -ms-1.5 grid rounded-lg px-1.5 py-2.5",
            CODE_EDITOR_TEXT,
            !isLocked && EDITABLE_CODE_CLASS,
          )}
        >
          {/* The text drawn at code size sets the field's height; the field over it takes the typing. */}
          {lines.map((line, index) => {
            const number = index + 1;
            const read = number <= (marks?.readLines ?? 0);

            return (
              <span className="relative min-w-0" key={number}>
                {focus?.kind === "input" && focus.index === number && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      // Inside the field's 1px outline, so the line still reads as one to edit.
                      "absolute inset-x-[calc(1px-0.375rem)] inset-y-0",
                      index === 0 &&
                        "top-[calc(1px-0.625rem)] rounded-tr-[calc(var(--radius-lg)-1px)]",
                      number === lineCount &&
                        "bottom-[calc(1px-0.625rem)] rounded-br-[calc(var(--radius-lg)-1px)]",
                      CODE_FOCUS_CLASS,
                    )}
                  />
                )}
                <span aria-hidden="true" className="invisible wrap-anywhere whitespace-pre-wrap">
                  {line || "\u200B"}
                </span>
                {marks && marks.readLines !== null && number <= marks.count && (
                  <span className="absolute -inset-e-7.5 top-1 flex size-4 items-center justify-center">
                    {read ? (
                      <Check
                        role="img"
                        aria-label={t("Line {number} read", { number: String(number) })}
                        className="text-success-text size-3.5"
                      />
                    ) : (
                      <Circle
                        role="img"
                        aria-label={t("Line {number} not read", { number: String(number) })}
                        className="text-muted-foreground size-3.5"
                      />
                    )}
                  </span>
                )}
              </span>
            );
          })}
          <textarea
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className={cn(
              CODE_INPUT_TEXT,
              "m-0 resize-none overflow-hidden border-0 bg-transparent px-[calc(0.375rem/0.875)] py-[calc(0.625rem/0.875)] wrap-anywhere whitespace-pre-wrap outline-none",
            )}
            id={id}
            onChange={(event) => onChange(event.target.value)}
            readOnly={isLocked}
            spellCheck={false}
            value={value}
            {...kept}
          />
        </div>
      </div>
    </div>
  );
}
