"use client";

import { charactersLeftNearLimit } from "@zoonk/ui/lib/characters-left";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps, createContext, use, useId, useState } from "react";

type CharactersLeftWords = (count: number) => string;

const CharactersLeftWordsContext = createContext<CharactersLeftWords | null>(null);

/** What a screen reader hears for the number left; `@zoonk/ui` has no catalog of its own. */
export function CharactersLeftWordsProvider({
  children,
  words,
}: {
  children: React.ReactNode;
  words: CharactersLeftWords;
}) {
  return <CharactersLeftWordsContext value={words}>{children}</CharactersLeftWordsContext>;
}

const DIGITS_WIDTH = "2rem";

const NUMBER_INPUT_MODES = new Set<CappedFieldProps<Field>["inputMode"]>(["decimal", "numeric"]);

type Field = HTMLInputElement | HTMLTextAreaElement;

type FieldValue = ComponentProps<"input">["value"];

type CappedFieldProps<T extends Field> = {
  "aria-describedby"?: string;
  defaultValue?: FieldValue;
  inputMode?: ComponentProps<"input">["inputMode"];
  maxLength?: number;
  onInput?: React.InputEventHandler<T>;
  style?: React.CSSProperties;
  value?: FieldValue;
};

/**
 * The room a field of many lines makes for the count rewraps its words narrower, which would make a
 * long text many lines taller and push what's below it down. So the field keeps the height it had
 * when the count came, and its words scroll inside it, until the count goes again.
 */
function heldHeightAfter({
  field,
  held,
  limit,
  wasShown,
}: {
  field: Field;
  held: number | null;
  limit: number;
  wasShown: boolean;
}): number | null {
  const shown = charactersLeftNearLimit({ length: field.value.length, limit }) !== null;

  if (!shown) {
    return null;
  }

  return wasShown ? held : field.getBoundingClientRect().height;
}

function describedBy(own: string | undefined, count: string | false): string | undefined {
  return [own, count].filter(Boolean).join(" ") || undefined;
}

function placementFor({ blockEnd, lines }: { blockEnd: string; lines: "many" | "one" }) {
  return lines === "many"
    ? { bottom: `calc(anchor(bottom) + ${blockEnd})` }
    : { bottom: "anchor(bottom)", top: "anchor(top)" };
}

function typedLength({
  defaultValue,
  typed,
  value,
}: {
  defaultValue: FieldValue;
  typed: number | null;
  value: FieldValue;
}) {
  if (value !== undefined) {
    return String(value).length;
  }

  return typed ?? String(defaultValue ?? "").length;
}

/**
 * A capped field shows how many characters are left once they run low, inside its own box at the
 * end, so what the learner keeps typing isn't dropped without them seeing why. A one-line field
 * always keeps room for the number, since its words scroll; a field of many lines makes room only
 * while it shows, so its words don't lose width the rest of the time. Nothing outside the field
 * moves either way. Spread `field` on the field, after its own props, and render `hint` right after
 * it.
 */
export function useCharactersLeft<T extends Field>(
  props: CappedFieldProps<T>,
  {
    blockEnd = "0.75rem",
    inlineEnd = "0.75rem",
    lines = "one",
  }: { blockEnd?: string; inlineEnd?: string; lines?: "many" | "one" } = {},
) {
  const id = useId();
  const words = use(CharactersLeftWordsContext);
  const [typed, setTyped] = useState<number | null>(null);
  const [heldHeight, setHeldHeight] = useState<number | null>(null);
  const { defaultValue, inputMode, maxLength, onInput, style, value } = props;

  if (maxLength === undefined || maxLength < 0 || NUMBER_INPUT_MODES.has(inputMode)) {
    return { className: undefined, field: {}, hint: null };
  }

  const anchor = `--characters-left-${id.replaceAll(/[^\w-]/gu, "")}`;
  const descriptionId = `${id}-characters-left`;

  const left = charactersLeftNearLimit({
    length: typedLength({ defaultValue, typed, value }),
    limit: maxLength,
  });

  const described = left !== null && words !== null;
  const keepsRoom = lines === "one" || left !== null;

  const field = {
    "aria-describedby": describedBy(props["aria-describedby"], described && descriptionId),
    onInput: (event: React.InputEvent<T>) => {
      onInput?.(event);
      const target = event.currentTarget;

      if (value === undefined) {
        setTyped(target.value.length);
      }

      if (lines === "many") {
        setHeldHeight(
          heldHeightAfter({
            field: target,
            held: heldHeight,
            limit: maxLength,
            wasShown: left !== null,
          }),
        );
      }
    },
    style: {
      ...style,
      "--characters-left-room": `calc(${inlineEnd} + ${DIGITS_WIDTH})`,
      anchorName: anchor,
      ...(left !== null && heldHeight !== null && { maxHeight: heldHeight }),
    },
  };

  const placement = placementFor({ blockEnd, lines });

  return {
    // Last in the field's classes, so it makes room over the field's own end padding while a
    // caller's wider padding at a breakpoint still wins and holds the number.
    className: keepsRoom ? "pe-(--characters-left-room)" : undefined,
    field,
    hint: (
      <>
        {left !== null && (
          <span
            aria-hidden="true"
            className={cn(
              "text-muted-foreground pointer-events-none absolute hidden items-center font-mono text-xs leading-4 tabular-nums supports-[anchor-name:--a]:flex",
              left === 0 && "text-destructive-text",
            )}
            data-slot="characters-left"
            style={{
              positionAnchor: anchor,
              right: `calc(anchor(right) + ${inlineEnd})`,
              ...placement,
            }}
          >
            {left}
          </span>
        )}

        {described && (
          <span className="sr-only" id={descriptionId}>
            {words(left)}
          </span>
        )}

        {words && (
          <span aria-live="polite" className="sr-only">
            {left === 0 ? words(0) : ""}
          </span>
        )}
      </>
    ),
  };
}
