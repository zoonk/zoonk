"use client";

import { SCREEN_ENTER } from "@zoonk/ui/hooks/use-keyboard";
import { cn } from "@zoonk/ui/lib/utils";
import { useEffect, useRef, useState } from "react";
import { TILES_CLASS, TileFace, type TileTone, getTileClass } from "./student-tile";

const TYPING_MS = 800;
const NO_ALERTS: readonly string[] = [];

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
export function FaceGrid({
  children,
  hasNotes = false,
  label,
}: {
  children: React.ReactNode;
  /** Some face has more under its name, which leaves the others in its row their own height. */
  hasNotes?: boolean;
  label: string;
}) {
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
      className={cn(TILES_CLASS, hasNotes && "items-start")}
      onFocus={(event) => setCurrent(event.target.dataset.face ?? null)}
      onKeyDown={onKeyDown}
      ref={ref}
    >
      {children}
    </ul>
  );
}

/**
 * One student to tap. `checked` answers the list's question, such as "Who's away?", and `note` says the rest to a
 * screen reader. `mark` is drawn in the corner.
 */
export function FaceTile({
  alerts = NO_ALERTS,
  checked,
  disabled = false,
  id,
  mark,
  name,
  note,
  onPress,
  personId,
  tone,
}: {
  /** What everyone with them must know. */
  alerts?: readonly string[];
  checked: boolean;
  disabled?: boolean;
  id: string;
  mark?: React.ReactNode;
  name: { full: string; short: string };
  note?: string;
  onPress: () => void;
  /** Whose ground is theirs on every page. */
  personId: string;
  tone: TileTone;
}) {
  return (
    <li className="contents">
      <button
        {...SCREEN_ENTER}
        aria-checked={checked}
        aria-disabled={disabled || undefined}
        className={getTileClass(tone)}
        data-face={id}
        data-name={name.full}
        onClick={disabled ? undefined : onPress}
        role="checkbox"
        suppressHydrationWarning
        tabIndex={-1}
        type="button"
      >
        <TileFace
          alerts={alerts}
          mark={mark}
          name={name}
          personId={personId}
          spoken={[name.full, note, ...alerts]}
          tone={tone}
        />
      </button>
    </li>
  );
}
