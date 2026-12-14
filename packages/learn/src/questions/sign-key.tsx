"use client";

import { InputGroupAddon, InputGroupButton } from "@zoonk/ui/components/input-group";
import { useExtracted } from "next-intl";
import { useLayoutEffect, useRef } from "react";

const LEADING_SIGN = /^\s*[-+−]?\s*/u;
const LEADING_MINUS = /^\s*[-−]/u;

function signLength(text: string): number {
  return LEADING_SIGN.exec(text)?.[0].length ?? 0;
}

function toggleSign(text: string): string {
  const digits = text.slice(signLength(text));
  return LEADING_MINUS.test(text) ? digits : `-${digits}`;
}

/**
 * The decimal keypads that phones show a web page can leave the minus out (iOS always does), so on
 * a touch screen a number field carries its own. The caret keeps its place among the digits.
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
  const keyRef = useRef<HTMLButtonElement>(null);
  const caretRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const caret = caretRef.current;
    caretRef.current = null;

    if (caret === null) {
      return;
    }

    const field = keyRef.current
      ?.closest("[data-slot=input-group]")
      ?.querySelector<HTMLInputElement>("[data-slot=input-group-control]");

    field?.focus();
    field?.setSelectionRange(caret, caret);
  });

  function toggle(field: HTMLInputElement | null | undefined) {
    const next = toggleSign(text);
    const isTyping = field !== null && field !== undefined && document.activeElement === field;
    const caret = isTyping ? (field.selectionStart ?? text.length) : text.length;

    caretRef.current = Math.max(signLength(next), caret - signLength(text) + signLength(next));
    onChange(next);
  }

  return (
    <InputGroupAddon align="inline-start" className="hidden pointer-coarse:flex">
      <InputGroupButton
        aria-label={t("Negative number")}
        aria-pressed={LEADING_MINUS.test(text)}
        className="text-base"
        disabled={disabled}
        onClick={(event) =>
          toggle(
            event.currentTarget
              .closest("[data-slot=input-group]")
              ?.querySelector<HTMLInputElement>("[data-slot=input-group-control]"),
          )
        }
        // Keeps the field focused, so the keypad stays open.
        onMouseDown={(event) => event.preventDefault()}
        ref={keyRef}
        size="icon-lg"
      >
        +/−
      </InputGroupButton>
    </InputGroupAddon>
  );
}
