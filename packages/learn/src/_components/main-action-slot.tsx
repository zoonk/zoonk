"use client";

import { createContext, use, useLayoutEffect, useState } from "react";

type Place = (value: React.ReactNode) => void;

const PlaceContext = createContext<Place | null>(null);
const PlacedContext = createContext<React.ReactNode>(null);
const PlaceNoteContext = createContext<Place | null>(null);
const PlacedNoteContext = createContext<React.ReactNode>(null);
const PlaceSoundContext = createContext<Place | null>(null);
const PlacedSoundContext = createContext<React.ReactNode>(null);

export function MainActionSlotProvider({ children }: { children: React.ReactNode }) {
  const [placed, setPlaced] = useState<React.ReactNode>(null);
  const [note, setNote] = useState<React.ReactNode>(null);
  const [sound, setSound] = useState<React.ReactNode>(null);

  return (
    <PlaceContext value={setPlaced}>
      <PlaceSoundContext value={setSound}>
        <PlacedContext value={placed}>
          <PlaceNoteContext value={setNote}>
            <PlacedNoteContext value={note}>
              <PlacedSoundContext value={sound}>{children}</PlacedSoundContext>
            </PlacedNoteContext>
          </PlaceNoteContext>
        </PlacedContext>
      </PlaceSoundContext>
    </PlaceContext>
  );
}

/** Around the bar's own main action: a question's action takes its place while it has one. */
export function MainActionSlot({ children }: { children: React.ReactNode }) {
  return use(PlacedContext) ?? children;
}

/** Whether a question placed its action in the bar; the caller renders again whenever that action changes. */
export function useHasPlacedMainAction(): boolean {
  return use(PlacedContext) !== null;
}

export function usePlacedMainActionNote(): React.ReactNode {
  return use(PlacedNoteContext);
}

/**
 * A question answered by something other than "Check" (a recording) draws its main action in the
 * bar, where Check is, in reach of a thumb, with the line about it (`note`) right over the bar.
 * Without a bar that offers the slot both stay in place.
 */
export function MainActionInBar({
  children,
  note = null,
}: {
  children: React.ReactNode;
  note?: React.ReactNode;
}) {
  const place = use(PlaceContext);
  const placeNote = use(PlaceNoteContext);

  useLayoutEffect(() => {
    if (children !== null && place) {
      place(children);
      return () => place(null);
    }
  }, [children, place]);

  useLayoutEffect(() => {
    if (note !== null && placeNote) {
      placeNote(note);
      return () => placeNote(null);
    }
  }, [note, placeNote]);

  if (place) {
    return null;
  }

  return (
    <>
      {note}
      {children}
    </>
  );
}

export function usePlacedSound(): React.ReactNode {
  return use(PlacedSoundContext);
}

/**
 * A question asked by ear plays its sound from the bar, beside the main action, where a reading
 * screen has its own. Without a bar that offers the slot it stays in place.
 */
export function SoundInBar({ children }: { children: React.ReactNode }) {
  const place = use(PlaceSoundContext);

  useLayoutEffect(() => {
    place?.(children);
  }, [children, place]);

  useLayoutEffect(() => () => place?.(null), [place]);

  return place ? null : children;
}
