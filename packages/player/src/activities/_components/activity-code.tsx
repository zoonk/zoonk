"use client";

import {
  CODE_FIELD_TEXT,
  CodeLineNumber,
  CodeTokens,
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
import { keyedByPosition } from "../_utils/position-keys";
import { ACTIVITY_FIELD_CLASS } from "./activity-canvas";

const FIELD_RESET =
  "col-start-1 row-start-1 m-0 min-w-0 resize-none overflow-hidden border-0 bg-transparent p-0 whitespace-pre text-transparent caret-foreground outline-none selection:bg-viz-accent-soft placeholder:text-muted-foreground";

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
    <span className="grid min-w-0 flex-1" data-slot="activity-code-line-input">
      <span
        aria-hidden="true"
        className="col-start-1 row-start-1 wrap-anywhere whitespace-pre-wrap"
        style={hang}
      >
        <CodeTokens field tokens={gluedTokens(tokens)} />
      </span>

      {/* Reaches a 44 px tap target into the rows around it, so its own row keeps one line height. */}
      <textarea
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        className={cn(
          FIELD_RESET,
          "relative z-10 -my-(--target-pad) w-full py-(--target-pad) wrap-anywhere whitespace-pre-wrap [--target-pad:max(0px,calc((44px-1lh)/2))]",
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

export function ActivityCodeEditor({
  className,
  editorRef,
  label,
  language,
  onChange,
  onSubmit,
  value,
  ...props
}: Omit<React.ComponentProps<"textarea">, "onChange" | "value"> & {
  editorRef?: React.Ref<HTMLTextAreaElement>;
  label: string;
  language: string;
  onChange: (value: string) => void;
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
            "grid w-full grid-cols-[max-content_minmax(0,1fr)] px-3 py-3",
            CODE_FIELD_TEXT,
          )}
          style={{ gridTemplateRows: `repeat(${lines.length}, auto)` }}
        >
          {keyedByPosition(highlightCode(value, language), codeLineText).map(
            ({ item, key }, index) => (
              <div aria-hidden="true" className="contents" key={key}>
                <CodeLineNumber number={index + 1} style={{ gridRow: index + 1 }} />

                <div
                  className="col-start-2 wrap-anywhere whitespace-pre-wrap"
                  style={{ gridRow: index + 1 }}
                >
                  <CodeTokens field tokens={item} />
                </div>
              </div>
            ),
          )}

          <textarea
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className={cn(
              FIELD_RESET,
              "relative col-start-2 row-span-full -my-3 min-h-lh w-full py-3 wrap-anywhere whitespace-pre-wrap [font:inherit]",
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
      </SidewaysScroll>
    </div>
  );
}
