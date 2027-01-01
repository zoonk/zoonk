"use client";

import {
  CODE_EDITOR_TEXT,
  CodeLineNumber,
  CodeTokens,
  MARKED_BAND,
  MARKED_EDGE,
  codeIndent,
  gluedIndent,
  gluedTokens,
  ungluedIndent,
  wrapIndent,
} from "@zoonk/learn/code/code-listing";
import { type CodeToken, codeLineText, highlightCode } from "@zoonk/learn/code/highlight-code";
import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { type LineRange } from "@zoonk/utils/code-fence";
import { useExtracted } from "next-intl";
import { keyedByPosition } from "../_utils/position-keys";
import { ACTIVITY_FIELD_CLASS } from "./activity-canvas";

const FIELD_RESET =
  "m-0 min-w-0 resize-none overflow-hidden border-0 bg-transparent p-0 whitespace-pre text-transparent caret-foreground outline-none selection:bg-viz-accent-soft placeholder:text-muted-foreground";

// Keep iOS's focus zoom threshold while matching the 14px code drawn under the field.
export const CODE_INPUT_TEXT =
  "absolute start-0 top-0 h-[calc(100%/0.875)] w-[calc(100%/0.875)] origin-top-left scale-[0.875] text-base/[calc(1.5rem/0.875)]";

/**
 * `tokens` are the line's colors as the whole program reads them, so a comment or string that
 * opened on an earlier line colors it too.
 */
export function ActivityCodeLineInput({
  onChange,
  tokens,
  value,
  ...props
}: Omit<React.ComponentProps<"textarea">, "onChange" | "value"> & {
  onChange: (value: string) => void;
  tokens: readonly CodeToken[];
  value: string;
}) {
  const shown = gluedIndent(value);
  const kept = useKeptTyping({ value: shown });
  const hang = wrapIndent(codeIndent(value));

  return (
    <span className="relative grid min-w-0 flex-1" data-slot="activity-code-line-input">
      <span
        aria-hidden="true"
        className="col-start-1 row-start-1 py-2.5 wrap-anywhere whitespace-pre-wrap"
        style={hang}
      >
        <CodeTokens field tokens={gluedTokens(tokens)} />
      </span>

      <textarea
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        className={cn(
          FIELD_RESET,
          CODE_INPUT_TEXT,
          "z-10 py-[calc(5lh/12)] wrap-anywhere whitespace-pre-wrap",
        )}
        onChange={(event) => onChange(ungluedIndent(event.target.value.replaceAll(/[\r\n]/gu, "")))}
        rows={1}
        spellCheck={false}
        style={hang}
        value={shown}
        {...props}
        {...kept}
      />
    </span>
  );
}

/** A line's number as a button that marks it, as wide as a thumb needs on a phone. */
function MarkLine({
  isMarked,
  number,
  onMark,
}: {
  isMarked: boolean;
  number: number;
  onMark: (line: number, isRange: boolean) => void;
}) {
  const t = useExtracted();

  return (
    <button
      aria-label={t({
        description:
          "Next to a line of code its writer can make stand out. A screen reader also says whether it does.",
        message: "Mark line {number}",
        values: { number: String(number) },
      })}
      aria-pressed={isMarked}
      className={cn(
        "hover:text-foreground focus-visible:ring-ring/50 z-20 col-start-1 flex items-stretch justify-end ps-3 outline-none focus-visible:ring-3 focus-visible:ring-inset pointer-coarse:min-w-11",
        isMarked && MARKED_BAND,
      )}
      onClick={(event) => onMark(number, event.shiftKey)}
      style={{ gridRow: number }}
      type="button"
    >
      <CodeLineNumber className={cn(isMarked && "text-foreground")} number={number} />
    </button>
  );
}

const NOTHING_MARKED: readonly LineRange[] = [];

const isIn = (number: number, ranges: readonly LineRange[]) =>
  ranges.some(({ from, to }) => number >= from && number <= to);

export function ActivityCodeEditor({
  className,
  editorRef,
  label,
  language,
  marked = NOTHING_MARKED,
  onChange,
  onMark,
  onSubmit,
  value,
  ...props
}: Omit<React.ComponentProps<"textarea">, "onChange" | "value"> & {
  editorRef?: React.Ref<HTMLTextAreaElement>;
  label: string;
  language: string;
  /** The lines that stand out. */
  marked?: readonly LineRange[];
  onChange: (value: string) => void;
  /** Presses on a line's number; `isRange` with Shift, for every line since the last one. */
  onMark?: (line: number, isRange: boolean) => void;
  onSubmit?: () => void;
  value: string;
}) {
  const lines = value.split("\n");
  const kept = useKeptTyping({ value });

  return (
    <div className={cn(ACTIVITY_FIELD_CLASS, className)} data-slot="activity-code-editor">
      <SidewaysScroll label={label}>
        <div
          className={cn(
            "grid w-full grid-cols-[max-content_minmax(0,1fr)] py-3",
            // A marked line goes from edge to edge.
            !onMark && "px-3",
            CODE_EDITOR_TEXT,
          )}
          style={{ gridTemplateRows: `repeat(${lines.length}, auto)` }}
        >
          {keyedByPosition(highlightCode(value, language), codeLineText).map(
            ({ item, key }, index) => (
              <div aria-hidden="true" className="contents" key={key}>
                {!onMark && <CodeLineNumber number={index + 1} style={{ gridRow: index + 1 }} />}

                <div
                  className={cn(
                    "col-start-2 wrap-anywhere whitespace-pre-wrap",
                    onMark && "ps-1.5 pe-3",
                    isIn(index + 1, marked) && [MARKED_BAND, MARKED_EDGE],
                  )}
                  style={{ gridRow: index + 1 }}
                >
                  <CodeTokens field tokens={item} />
                </div>
              </div>
            ),
          )}

          {onMark &&
            lines.map((line, index) => (
              <MarkLine
                isMarked={isIn(index + 1, marked)}
                key={`${String(index)}:${line}`}
                number={index + 1}
                onMark={onMark}
              />
            ))}

          <div
            className={cn(
              "relative col-start-2 row-span-full -my-3 min-h-12 min-w-0",
              onMark && "ms-1.5 me-3",
            )}
          >
            <textarea
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              className={cn(
                FIELD_RESET,
                CODE_INPUT_TEXT,
                "py-[calc(0.75rem/0.875)] wrap-anywhere whitespace-pre-wrap",
              )}
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={(event) => {
                if (onSubmit && event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  onSubmit();
                }
              }}
              ref={editorRef}
              rows={lines.length}
              spellCheck={false}
              value={value}
              wrap="soft"
              {...props}
              {...kept}
            />
          </div>
        </div>
      </SidewaysScroll>
    </div>
  );
}
