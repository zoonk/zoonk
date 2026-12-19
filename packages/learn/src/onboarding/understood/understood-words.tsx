"use client";

import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { Button } from "@zoonk/ui/components/button";
import { useCharactersLeft } from "@zoonk/ui/components/characters-left";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { focusOnPointer } from "../../questions/answer-field";
import { GOAL_PANEL_CLASS } from "../entry/goal-field";
import { TypedGoal } from "../entry/typed-goal";

export function UnderstoodWords({
  disabled,
  onCancel,
  onRewrite,
  rewriting,
  submitVariant,
  words,
}: {
  disabled: boolean;
  onCancel: () => void;
  onRewrite: (words: string) => void;
  rewriting: boolean;
  /** Filled, unless the screen's bar holds a filled button meanwhile. */
  submitVariant: "default" | "outline";
  words: string;
}) {
  const t = useExtracted();
  const inputId = useId();
  const hintId = useId();
  const [value, setValue] = useState(words);
  const trimmed = value.trim();

  const charactersLeft = useCharactersLeft<HTMLTextAreaElement>(
    { "aria-describedby": hintId, maxLength: MAX_GOAL_PROMPT_LENGTH, value },
    { blockEnd: "0rem", inlineEnd: "0rem", lines: "many" },
  );

  if (!rewriting) {
    return <TypedGoal goal={words} />;
  }

  const submit = () => {
    if (!trimmed || disabled) {
      return;
    }

    if (trimmed === words.trim()) {
      onCancel();
      return;
    }

    onRewrite(trimmed);
  };

  return (
    <form
      className={cn(GOAL_PANEL_CLASS, "flex flex-col gap-3 p-3 pl-4")}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="text-muted-foreground text-sm" htmlFor={inputId}>
        {t("What you wrote")}
      </label>

      <textarea
        aria-describedby={hintId}
        className={cn(
          "field-sizing-content max-h-48 min-h-11 w-full min-w-0 resize-none bg-transparent text-lg leading-snug outline-none",
          charactersLeft.className,
        )}
        id={inputId}
        maxLength={MAX_GOAL_PROMPT_LENGTH}
        onChange={(event) => setValue(event.target.value)}
        onFocus={(event) => {
          const { length } = event.currentTarget.value;
          event.currentTarget.setSelectionRange(length, length);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onCancel();
          }

          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            submit();
          }
        }}
        ref={focusOnPointer}
        value={value}
        {...charactersLeft.field}
      />
      {charactersLeft.hint}

      <p className="text-muted-foreground text-sm" id={hintId}>
        {t("We’ll read it again. To fix one detail, use its pencil below.")}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!trimmed || disabled}
          focusableWhenDisabled
          size="lg"
          type="submit"
          variant={submitVariant}
        >
          {t("Read it again")}
        </Button>
        <Button onClick={onCancel} size="lg" type="button" variant="ghost">
          {t("Cancel")}
        </Button>
      </div>
    </form>
  );
}
