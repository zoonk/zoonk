"use client";

import { SCREEN_ENTER } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { useEffect, useRef, useState } from "react";
import { Face } from "./face";

const TYPING_MS = 800;

/** Plain letters with no spaces, so "e" finds Élise and "anas" Ana Souza: Space marks whoever is found. */
function toLetters(name: string): string {
  return name
    .normalize("NFD")
    .replaceAll(/[\p{Diacritic}\s]/gu, "")
    .toLowerCase();
}

function getRow(element: HTMLElement): number {
  return Math.round(element.getBoundingClientRect().top);
}

/** The face straight above or below, however many the screen puts in a row. */
function findInNextRow(faces: HTMLElement[], from: HTMLElement, step: -1 | 1): HTMLElement | null {
  const [row, { left }] = [getRow(from), from.getBoundingClientRect()];
  const others = faces.filter((face) => (getRow(face) - row) * step > 0);

  const nearest = others.toSorted(
    (a, b) =>
      (getRow(a) - getRow(b)) * step ||
      Math.abs(a.getBoundingClientRect().left - left) -
        Math.abs(b.getBoundingClientRect().left - left),
  );

  return nearest[0] ?? null;
}

function findNext(faces: HTMLElement[], from: HTMLElement, key: string): HTMLElement | null {
  const index = faces.indexOf(from);
  const isRtl = getComputedStyle(from).direction === "rtl";

  switch (key) {
    case "ArrowDown":
      return findInNextRow(faces, from, 1);
    case "ArrowLeft":
      return faces[index + (isRtl ? 1 : -1)] ?? null;
    case "ArrowRight":
      return faces[index + (isRtl ? -1 : 1)] ?? null;
    case "ArrowUp":
      return findInNextRow(faces, from, -1);
    case "End":
      return faces.at(-1) ?? null;
    case "Home":
      return faces[0] ?? null;
    default:
      return null;
  }
}

/**
 * A class as faces to tap. One Tab reaches it, the arrows move in it, and typing a name goes straight
 * there, so a keyboard marks three of 26 as fast as a thumb.
 */
export function FaceGrid({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLUListElement>(null);
  const typed = useRef({ at: 0, text: "" });
  const [current, setCurrent] = useState<string | null>(null);

  const listFaces = () => [...(ref.current?.querySelectorAll<HTMLElement>("[data-face]") ?? [])];

  // One face takes Tab. React draws them again on each tap, so the attribute is set after it.
  useEffect(() => {
    const faces = listFaces();
    const active = faces.find((face) => face.dataset.face === current) ?? faces[0];

    faces.forEach((face) => {
      face.tabIndex = face === active ? 0 : -1;
    });
  });

  // With a keyboard the first name typed counts, with no Tab before it. A phone has nothing to focus.
  useEffect(() => {
    if (globalThis.matchMedia("(pointer: fine)").matches) {
      ref.current?.querySelector<HTMLElement>("[data-face]")?.focus({ preventScroll: true });
    }
  }, []);

  const findTyped = (faces: HTMLElement[], letter: string) => {
    const now = performance.now();
    const text = now - typed.current.at < TYPING_MS ? typed.current.text + letter : letter;
    typed.current = { at: now, text };
    return faces.find((face) => toLetters(face.dataset.name ?? "").startsWith(toLetters(text)));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof HTMLElement)) {
      return;
    }

    const faces = listFaces();
    const isLetter = event.key.length === 1 && /\p{L}|\p{N}/u.test(event.key);

    const next = isLetter ? findTyped(faces, event.key) : findNext(faces, event.target, event.key);

    if (next) {
      event.preventDefault();
      next.focus();
    }
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The faces inside take the keys; the list only moves between them.
    <ul
      aria-label={label}
      className="grid grid-cols-4 gap-1.5 sm:grid-cols-5 sm:gap-2 lg:grid-cols-7 lg:gap-3"
      onFocus={(event) => setCurrent(event.target.dataset.face ?? null)}
      onKeyDown={onKeyDown}
      ref={ref}
    >
      {children}
    </ul>
  );
}

export type FaceTone = "outline" | "plain" | "solid";

const TONE_CLASS: Record<FaceTone, string> = {
  outline: "bg-background ring-foreground ring-2 ring-inset",
  plain: "bg-muted/60 hover:bg-muted",
  solid: "bg-foreground text-background picked:forced-fill",
};

/**
 * One student to tap. `checked` answers the list's question, such as "Who's missing?", and `note` says the
 * rest to a screen reader. `mark` is drawn in the corner.
 */
export function FaceTile({
  checked,
  disabled = false,
  id,
  initials,
  mark,
  name,
  note,
  onPress,
  tone,
  warning,
}: {
  checked: boolean;
  disabled?: boolean;
  id: string;
  initials: string;
  mark?: React.ReactNode;
  name: { full: string; short: string };
  note?: string;
  onPress: () => void;
  tone: FaceTone;
  /** Drawn in the other corner. */
  warning?: React.ReactNode;
}) {
  return (
    <li className="contents">
      <button
        {...SCREEN_ENTER}
        aria-checked={checked}
        aria-disabled={disabled || undefined}
        aria-label={note ? `${name.full}, ${note}` : name.full}
        className={cn(
          "focus-visible:ring-ring/50 press relative flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-2 text-center outline-none select-none focus-visible:ring-[3px] lg:gap-2 lg:py-5",
          "[@media(max-height:44rem)]:max-lg:gap-0.5 [@media(max-height:44rem)]:max-lg:py-1.5",
          TONE_CLASS[tone],
        )}
        data-face={id}
        data-name={name.full}
        onClick={disabled ? undefined : onPress}
        role="checkbox"
        suppressHydrationWarning
        tabIndex={-1}
        type="button"
      >
        <Face
          className={cn(
            "lg:size-12 lg:text-sm [@media(max-height:44rem)]:max-lg:size-7",
            tone === "solid" ? "bg-background/15 text-background" : "bg-background",
          )}
          initials={initials}
        />
        <span
          aria-hidden="true"
          className="line-clamp-2 w-full text-xs leading-4 font-medium wrap-anywhere lg:line-clamp-1"
        >
          {name.short}
        </span>
        {mark && (
          <span className="absolute inset-e-1.5 top-1.5 [&_svg]:size-3.5 lg:[&_svg]:size-4">
            {mark}
          </span>
        )}
        {warning && (
          <span
            className={cn(
              "absolute inset-s-1.5 top-1.5 [&_svg]:size-3.5 lg:[&_svg]:size-4",
              // A filled tile is as light or dark as the other mode's page.
              tone === "solid" ? "text-warning dark:text-amber-800" : "text-warning-text",
            )}
          >
            {warning}
          </span>
        )}
      </button>
    </li>
  );
}
