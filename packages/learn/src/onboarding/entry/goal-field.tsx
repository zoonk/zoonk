"use client";

import { useCharactersLeft } from "@zoonk/ui/components/characters-left";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { EnterButton } from "../../_components/enter-button";

/** A line as tall as the button beside it, so one line of words and the button share a center. */
const GOAL_FIELD_TEXT_CLASS = "py-[calc((var(--control-height)-1.5rem)/2)] text-lg leading-6";

/**
 * For a box whose filled button sits under the words: their line already carries room above and
 * below it, so the top and the gap give that much less, and the words and the button get the same
 * room on every side.
 */
export const GOAL_FIELD_STACKED_CLASS =
  "gap-0 px-4 pt-[calc(--spacing(3)-(var(--control-height)-1.5rem)/2)] pb-4";

const GOAL_FIELD = "goal";

/**
 * The box is uncontrolled (`defaultValue`), so a tap before the form's code arrived is sent once it
 * has, with what was typed.
 */
export function useGoalFieldAction({
  canSendEmpty = false,
  defaultValue = "",
  onSend,
}: {
  canSendEmpty?: boolean;
  defaultValue?: string;
  onSend: (goal: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const mounted = useIsMounted();
  const [hasWords, setHasWords] = useState(Boolean(defaultValue.trim()));

  const send = (words: string) => {
    const goal = words.trim();

    if (goal || canSendEmpty) {
      onSend(goal);
      return;
    }

    ref.current?.focus();
  };

  const action = (data: FormData) => {
    const words = data.get(GOAL_FIELD);
    send(typeof words === "string" ? words : "");
  };

  /** Puts `words` in the box as if typed, without taking focus. */
  const replace = (words: string) => {
    const field = ref.current;

    if (field) {
      field.value = words;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };

  const fill = (words: string) => {
    replace(words);
    ref.current?.focus();
  };

  const onInput = (event: React.InputEvent<HTMLTextAreaElement>) =>
    setHasWords(Boolean(event.currentTarget.value.trim()));

  return {
    action,
    disabled: mounted && !hasWords && !canSendEmpty,
    field: { name: GOAL_FIELD, onInput, ref },
    fill,
    replace,
    send,
  };
}

/**
 * Words focused on their own as the page opened (`data-autofocused`) only darken the line until
 * they're left, so the page's first sight isn't a ring.
 */
export const GOAL_PANEL_CLASS =
  "bg-card inset-ring-input has-[textarea[data-autofocused]:focus]:inset-ring-foreground/35 contrast-more:has-[textarea[data-autofocused]:focus]:inset-ring-ring contrast-more:has-[textarea:focus-visible]:ring-ring/50 contrast-more:has-[textarea:focus-visible]:ring-[3px] has-[textarea:focus-visible:not([data-autofocused])]:inset-ring-ring has-[textarea:focus-visible:not([data-autofocused])]:ring-ring/50 rounded-xl inset-ring transition-shadow has-[textarea:focus-visible:not([data-autofocused])]:ring-[3px] motion-reduce:transition-none";

export function GoalField({ className, ...props }: React.ComponentProps<"form">) {
  return (
    <form
      className={cn(GOAL_PANEL_CLASS, "flex items-end gap-2 p-3 text-left", className)}
      data-slot="goal-field"
      {...props}
    />
  );
}

export function GoalFieldLabel({
  children,
  className,
  htmlFor,
}: {
  children: React.ReactNode;
  className?: string;
  htmlFor: string;
}) {
  return (
    <label
      className={cn(
        GOAL_FIELD_TEXT_CLASS,
        "text-foreground shrink-0 self-start pb-0 font-medium whitespace-nowrap",
        className,
      )}
      htmlFor={htmlFor}
    >
      {children}
    </label>
  );
}

/** The example keeps its line wraps in the grid even after the field holds words. */
export function GoalFieldExample({ children, id }: { children: React.ReactNode; id: string }) {
  const t = useExtracted("goalField");

  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          GOAL_FIELD_TEXT_CLASS,
          "text-muted-foreground pointer-events-none col-start-1 row-start-1 min-w-0 select-none",
          "group-has-[textarea:not(:placeholder-shown)]/goal:invisible",
        )}
        data-slot="goal-example"
      >
        {children}
      </span>
      <span className="sr-only" id={id}>
        {t.rich("For example: <example></example>", { example: () => children })}
      </span>
    </>
  );
}

/**
 * Takes focus as it shows only with a fine pointer, and not from a control the keyboard is on: on a
 * phone, focus would raise the keyboard.
 */
export function GoalFieldText({
  autoFocusOnPointer = false,
  className,
  onBlur,
  onKeyDown,
  ref,
  ...props
}: Omit<React.ComponentProps<"textarea">, "ref"> & {
  autoFocusOnPointer?: boolean;
  ref?: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const fieldRef = ref ?? ownRef;

  const kept = useKeptTyping(props);

  const charactersLeft = useCharactersLeft<HTMLTextAreaElement>(props, {
    blockEnd: "calc((var(--control-height) - 1.5rem) / 2)",
    inlineEnd: "0rem",
    lines: "many",
  });

  useEffect(() => {
    const field = fieldRef.current;

    /** A clicked sidebar link can keep pointer focus after navigation; keyboard focus stays put. */
    if (
      field &&
      autoFocusOnPointer &&
      document.activeElement !== field &&
      !document.activeElement?.matches(":focus-visible") &&
      globalThis.matchMedia("(pointer: fine)").matches
    ) {
      field.dataset.autofocused = "";
      field.focus();
    }
  }, [autoFocusOnPointer, fieldRef]);

  return (
    <>
      <textarea
        autoComplete="off"
        className={cn(
          GOAL_FIELD_TEXT_CLASS,
          "placeholder:text-muted-foreground min-h-control field-sizing-content max-h-48 w-full min-w-0 resize-none bg-transparent outline-none",
          className,
          charactersLeft.className,
        )}
        enterKeyHint="go"
        onBlur={(event) => {
          onBlur?.(event);
          delete event.currentTarget.dataset.autofocused;
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);

          if (
            !event.defaultPrevented &&
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
        ref={fieldRef}
        rows={1}
        {...props}
        {...charactersLeft.field}
        {...kept}
      />
      {charactersLeft.hint}
    </>
  );
}

export function GoalFieldSubmit({
  children,
  className,
  ...props
}: Omit<React.ComponentProps<typeof EnterButton>, "enter" | "size" | "type">) {
  return (
    // Enter in the goal's field submits its form, so the key is the field's.
    <EnterButton
      className={cn("shrink-0 grow-0 basis-auto rounded-md px-4", className)}
      enter="host"
      size="lg"
      type="submit"
      {...props}
    >
      {children}
    </EnterButton>
  );
}
