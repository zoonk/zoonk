"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { Check, CornerDownLeft } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { ACTIVITY_BOX_CLASS, ACTIVITY_EMPTY_CLASS } from "../_components/activity-canvas";
import { keyedByPosition } from "../_utils/position-keys";
import { type WatchedValue } from "./tracer-steps";

/** What the program holds in memory, under its lines: a value the last line changed is lit. */
export function TracerVariables({ values }: { values: readonly WatchedValue[] }) {
  const t = useExtracted();

  return (
    <dl
      aria-label={t("Variables")}
      className="flex flex-wrap gap-1.5 border-t px-3 py-2.5 font-mono"
    >
      {values.map((item) => (
        <div
          className={cn(
            "flex max-w-full min-w-20 flex-col rounded-lg border px-2.5 py-1.5 transition-colors",
            item.changed && "border-viz-highlight bg-viz-highlight-soft",
            item.value === null && ACTIVITY_EMPTY_CLASS,
          )}
          key={item.name}
        >
          <dt className="text-muted-foreground text-xs wrap-break-word">{item.name}</dt>
          <dd className="text-xl leading-7 font-semibold wrap-break-word tabular-nums">
            {item.value ?? (
              <>
                <span aria-hidden="true">{"\u200B"}</span>
                <span className="sr-only">{t("not set")}</span>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The lines the program reads, in order: those read at an earlier step are done, those the current
 * step's line read are lit like a value it changed, and the rest wait. Each row keeps its room in
 * every state, so stepping moves nothing.
 */
export function TracerInput({
  lines,
  read,
  readBefore,
}: {
  lines: readonly string[];
  read: number;
  readBefore: number;
}) {
  const t = useExtracted();
  const labelId = useId();

  return (
    <div className={cn(ACTIVITY_BOX_CLASS, "flex flex-col gap-0.5 px-3 py-3")}>
      <p className="text-muted-foreground text-xs font-medium" id={labelId}>
        {t("Input")}
      </p>

      <ol aria-labelledby={labelId} className="-mx-1.5 flex flex-col font-mono text-sm leading-6">
        {keyedByPosition(lines, (line) => line).map(({ item: line, key }, index) => {
          const isDone = index < readBefore;
          const isCurrent = !isDone && index < read;

          return (
            <li
              className={cn(
                "flex items-center gap-1.5 rounded-md px-1.5",
                isCurrent && "bg-viz-highlight-soft text-viz-highlight-text forced-fill",
                isDone && "text-muted-foreground",
              )}
              key={key}
            >
              <span className="min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap">
                {line === "" ? (
                  <>
                    <CornerDownLeft
                      aria-hidden="true"
                      className="text-muted-foreground inline size-3.5 align-[-0.125em]"
                    />
                    <span className="sr-only">{t("Empty line")}</span>
                  </>
                ) : (
                  line
                )}
              </span>

              <Check
                aria-hidden="true"
                className={cn("size-3.5 shrink-0", !isDone && "invisible")}
              />
              {isDone && (
                <span className="sr-only">
                  {t({
                    description:
                      "[line-was-read] For screen readers: the program already read this line of its input.",
                    message: "Read",
                  })}
                </span>
              )}
              {isCurrent && <span className="sr-only">{t("Read on this step")}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
