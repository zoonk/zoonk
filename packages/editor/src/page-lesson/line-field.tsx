"use client";

import { countCharacters } from "@zoonk/core/brands/lesson-drafts/draft-problems";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { BoldIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { TheirChange } from "../changes/their-change";
import { useBoldField } from "../lesson/use-bold-field";

const NEAR_LIMIT = 25;

export type Theirs = { forget: () => void; words: string } | undefined;

/** The one line of a screen, as it reads there. Bold is a press on the words, never a mark. */
export function LineField({
  example,
  label,
  language,
  onChange,
  onEnter,
  problem,
  theirs,
  tools,
  value,
}: {
  /** What a good one says, where they type theirs. */
  example: string;
  label: string;
  language: string;
  onChange: (text: string) => void;
  /** It's one line, so Enter goes on. */
  onEnter: () => void;
  problem?: string;
  theirs: Theirs;
  /** What else can be done with the screen, at the end of its first row. */
  tools?: React.ReactNode;
  value: string;
}) {
  const t = useExtracted();
  const id = useId();
  const left = PAGE_LESSON_LIMITS.line - countCharacters(value);

  const { isBold, ref, save, toggle } = useBoldField({ focuses: false, language, onChange, value });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <span className="text-sm font-medium" id={id}>
          {label}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            aria-label={t({ description: "Makes the selected words bold.", message: "Bold" })}
            aria-pressed={isBold}
            className="aria-pressed:bg-muted"
            onClick={toggle}
            // Keeps what's selected in the line.
            onMouseDown={(event) => event.preventDefault()}
            size="icon"
            variant="ghost"
          >
            <BoldIcon aria-hidden="true" />
          </Button>
          {tools}
        </div>
      </div>
      <div className="relative">
        <div
          aria-describedby={problem ? `${id}-problem` : undefined}
          aria-invalid={problem ? true : undefined}
          aria-labelledby={id}
          aria-multiline="false"
          className={cn(
            "border-input text-reading aria-invalid:border-destructive focus-visible:border-ring focus-visible:ring-ring/50 min-h-16 w-full rounded-lg border px-3 py-2.5 whitespace-pre-wrap outline-none focus-visible:ring-[3px] pointer-coarse:text-base",
            value === "" &&
              "before:text-muted-foreground before:pointer-events-none before:float-left before:h-0 before:content-[attr(data-hint)]",
          )}
          contentEditable="plaintext-only"
          data-hint={withoutBold(example)}
          data-line-field=""
          lang={language}
          onInput={(event) => save(event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onEnter();
            } else if ((event.metaKey || event.ctrlKey) && event.key === "b") {
              event.preventDefault();
              toggle();
            }
          }}
          ref={ref}
          role="textbox"
          tabIndex={0}
        />
        {left <= NEAR_LIMIT && (
          <span
            aria-live="polite"
            className={cn(
              "text-muted-foreground pointer-events-none absolute right-3 bottom-2 font-mono text-xs tabular-nums",
              left < 0 && "text-destructive-text",
            )}
          >
            {left}
          </span>
        )}
      </div>
      {problem && (
        <p className="text-destructive-text text-sm" id={`${id}-problem`} role="alert">
          {problem}
        </p>
      )}
      {theirs && (
        <TheirChange
          onTake={() => {
            onChange(theirs.words);
            theirs.forget();
          }}
          words={withoutBold(theirs.words)}
        />
      )}
    </div>
  );
}
