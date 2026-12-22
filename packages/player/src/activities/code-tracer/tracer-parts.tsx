"use client";

import { CodeListing } from "@zoonk/learn/code/code-listing";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { Check, CornerDownLeft, StepBack, StepForward, X } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { ACTIVITY_BOX_CLASS } from "../_components/activity-canvas";
import { keyedByPosition } from "../_utils/position-keys";
import { type WatchedValue } from "./tracer-steps";

export function TracerVariables({ values }: { values: readonly WatchedValue[] }) {
  const t = useExtracted();

  return (
    <dl aria-label={t("Variables")} className="-mx-2 flex flex-wrap gap-1 font-mono">
      {values.map((item) => (
        <div
          className={cn(
            "flex w-max max-w-full shrink-0 flex-col rounded-xl px-2 py-1.5",
            item.changed && "bg-viz-highlight-soft",
          )}
          key={item.name}
        >
          <dt
            className={cn(
              "text-xs wrap-break-word",
              item.changed ? "text-viz-highlight-text" : "text-muted-foreground",
            )}
          >
            {item.name}
          </dt>
          <dd className="text-base font-semibold wrap-break-word tabular-nums">
            {item.changed && item.previous !== null && (
              <span className="text-viz-highlight-text mr-1 text-xs font-normal">
                {t("{value} →", { value: item.previous })}
              </span>
            )}
            {item.value ?? (
              <span className="text-muted-foreground font-sans font-normal">{t("not set")}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function TracerCode({
  code,
  currentLine,
  language,
}: {
  code: string;
  currentLine: number | null;
  language: string;
}) {
  const t = useExtracted();

  return (
    <CodeListing
      code={code}
      label={t("Code")}
      language={language}
      toneOf={(line) => (line === currentLine ? "current" : "plain")}
    />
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
              {isDone && <span className="sr-only">{t("Read")}</span>}
              {isCurrent && <span className="sr-only">{t("Read on this step")}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function TracerControls({
  canGoBack,
  canGoForward,
  label,
  onBack,
  onForward,
}: {
  canGoBack: boolean;
  canGoForward: boolean;
  label: string;
  onBack: () => void;
  onForward: () => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex items-center justify-between gap-2">
      <p aria-live="polite" className="text-muted-foreground text-xs font-medium tabular-nums">
        {label}
      </p>

      <div className="flex items-center gap-2">
        <Button
          aria-label={t("Step back")}
          disabled={!canGoBack}
          onClick={onBack}
          size="icon"
          variant="outline"
        >
          <StepBack aria-hidden="true" />
        </Button>
        <Button
          aria-label={t("Step forward")}
          disabled={!canGoForward}
          onClick={onForward}
          size="icon"
          variant="outline"
        >
          <StepForward aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

type PauseResult = { guess: string; isRight: boolean; question: string; traced: string };

export function TracerPredictionLog({ results }: { results: readonly PauseResult[] }) {
  const t = useExtracted();

  if (results.length === 0) {
    return null;
  }

  return (
    <ul aria-label={t("Your predictions")} className="flex flex-col gap-1.5">
      {results.map((result) => (
        <li className="flex items-start gap-2 text-sm leading-snug" key={result.question}>
          {result.isRight ? (
            <Check aria-hidden="true" className="text-success-text mt-0.5 size-4 shrink-0" />
          ) : (
            <X aria-hidden="true" className="text-destructive-text mt-0.5 size-4 shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-muted-foreground">
              <RichTextBlocks text={result.question} />
            </div>{" "}
            <span className="font-medium">
              {result.isRight
                ? t("You said {guess}, and it was.", { guess: result.guess })
                : t("You said {guess}; it was {traced}.", {
                    guess: result.guess,
                    traced: result.traced,
                  })}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
