import { type WordBankOption } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { ANSWER_TONE } from "@zoonk/learn/_components/answer-tone";
import { cn } from "@zoonk/ui/lib/utils";
import { type MouseEventHandler, type ReactNode, useId } from "react";
import { RomanizationText } from "./romanization-text";

function WordBankOptionContent({
  children,
  isInvisible = false,
}: {
  children: ReactNode;
  isInvisible?: boolean;
}) {
  return (
    <span
      className={cn(
        "flex min-w-0 flex-col items-center gap-0.5 text-center",
        isInvisible && "invisible",
      )}
    >
      {children}
    </span>
  );
}

function WordBankOptionDescription({ children, id }: { children: ReactNode; id: string }) {
  return (
    <span className="flex flex-col items-center" id={id}>
      {children}
    </span>
  );
}

function hasWordBankOptionDescription(option: WordBankOption): boolean {
  return Boolean(option.romanization);
}

function getWordBankButtonStateClass({
  disabled,
  isSelected,
}: {
  disabled: boolean;
  isSelected: boolean;
}) {
  if (isSelected) {
    return "bg-muted ring-transparent";
  }

  if (disabled) {
    return "opacity-50";
  }

  return "hover:bg-muted/60 held-pressed:bg-muted held-pressed:ring-transparent";
}

export const WORD_CHIP_CLASS = cn(
  "focus-visible:outline-ring/50 text-reading flex min-h-11 max-w-full min-w-11 flex-col items-center justify-center rounded-lg px-3.5 py-2 text-center leading-6 font-medium wrap-anywhere transition-colors outline-none select-none focus-visible:outline-3 focus-visible:outline-solid",
  ANSWER_TONE.idle,
);

export function WordBankOptionButton({
  disabled,
  isSelected = false,
  onToggle,
  option,
}: {
  disabled: boolean;
  isSelected?: boolean;
  onToggle: MouseEventHandler<HTMLButtonElement>;
  option: WordBankOption;
}) {
  const descriptionId = useId();
  const hasDescription = hasWordBankOptionDescription(option);
  const isDisabled = disabled || isSelected;
  const label = option.tileWord ?? option.word;

  return (
    <button
      aria-describedby={hasDescription && !isSelected ? descriptionId : undefined}
      aria-hidden={isSelected || undefined}
      aria-label={label}
      className={cn(WORD_CHIP_CLASS, getWordBankButtonStateClass({ disabled, isSelected }))}
      disabled={isDisabled}
      onClick={onToggle}
      type="button"
    >
      <WordBankOptionContent isInvisible={isSelected}>
        <span>{label}</span>

        {hasDescription && (
          <WordBankOptionDescription id={descriptionId}>
            <RomanizationText>{option.romanization}</RomanizationText>
          </WordBankOptionDescription>
        )}
      </WordBankOptionContent>
    </button>
  );
}
