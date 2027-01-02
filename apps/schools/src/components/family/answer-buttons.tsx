"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { ON_COVER_CLASS } from "../look/school-cover";

/** Two this short share a row, in any language. */
const SHORT = 14;

/** One tap answers. They weigh the same, each says all of itself, and the one they gave stays marked. */
export function AnswerButtons({
  busy,
  choices,
  chosen,
  language,
  onChoose,
}: {
  /** The one on its way. */
  busy: string | null;
  choices: readonly { key: string; label: string }[];
  chosen: string | null;
  language: string;
  onChoose: (key: string) => void;
}) {
  const isPair = choices.length === 2 && choices.every(({ label }) => label.length <= SHORT);

  return (
    <div className={cn("grid gap-3", isPair && "grid-cols-2")} role="group">
      {choices.map(({ key, label }) => (
        <Button
          aria-pressed={chosen === key}
          busy={busy === key}
          className={cn(
            ON_COVER_CLASS,
            "h-auto min-h-16 w-full justify-center py-3 text-lg font-semibold wrap-anywhere whitespace-normal",
            chosen === key && "border-foreground ring-foreground ring-1",
          )}
          disabled={busy !== null && busy !== key}
          focusableWhenDisabled
          icon={chosen === key ? <CheckIcon aria-hidden="true" /> : undefined}
          key={key}
          lang={language}
          onClick={() => onChoose(key)}
          type="button"
          variant="outline"
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
