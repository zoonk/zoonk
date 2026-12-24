"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";

const TALL = "h-auto min-h-15 w-full justify-center py-3 text-lg whitespace-normal wrap-anywhere";

/** One tap answers. Each says all of itself, and the one they gave stays marked. */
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
  const [only] = choices;

  if (only && choices.length === 1 && chosen !== only.key) {
    return (
      <EnterButton
        busy={busy === only.key}
        className={TALL}
        enter="off"
        lang={language}
        onClick={() => onChoose(only.key)}
        size="lg"
      >
        {only.label}
      </EnterButton>
    );
  }

  return (
    <div className="flex flex-col gap-3" role="group">
      {choices.map(({ key, label }) => (
        <Button
          aria-pressed={chosen === key}
          busy={busy === key}
          className={cn(TALL, chosen === key && "border-foreground ring-foreground ring-1")}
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
