"use client";

import { InputGroupAddon, InputGroupButton } from "@zoonk/ui/components/input-group";
import { useExtracted } from "next-intl";

const LEADING_MINUS = /^\s*[-−]\s*/u;

function toggleSign(text: string): string {
  return LEADING_MINUS.test(text) ? text.replace(LEADING_MINUS, "") : `-${text.trimStart()}`;
}

/**
 * The decimal keypad iOS shows a web page has no minus key, so on an iPhone or iPad touch screen
 * a number field carries one. Every other keyboard has its own.
 */
export function SignKey({
  disabled,
  onChange,
  text,
}: {
  disabled: boolean;
  onChange: (text: string) => void;
  text: string;
}) {
  const t = useExtracted();

  return (
    <InputGroupAddon
      align="inline-start"
      className="hidden supports-[-webkit-touch-callout:none]:pointer-coarse:flex"
    >
      <InputGroupButton
        aria-label={t("Negative number")}
        aria-pressed={LEADING_MINUS.test(text)}
        className="text-base"
        disabled={disabled}
        onClick={(event) => {
          onChange(toggleSign(text));

          event.currentTarget
            .closest("[data-slot=input-group]")
            ?.querySelector<HTMLInputElement>("[data-slot=input-group-control]")
            ?.focus();
        }}
        // Keeps the field focused, so the keypad stays open.
        onMouseDown={(event) => event.preventDefault()}
        size="icon-lg"
      >
        +/−
      </InputGroupButton>
    </InputGroupAddon>
  );
}
