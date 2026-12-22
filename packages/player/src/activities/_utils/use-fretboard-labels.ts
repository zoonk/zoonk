"use client";

import { displayStringName } from "@zoonk/core/library/activities/templates/_utils/music";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { GUITAR_TUNING } from "./guitar-voicing";
import { useNoteNames } from "./use-music-labels";

const OPEN_STRING_NAMES = ["E", "A", "D", "G", "B", "E"] as const;

/** `spell` names a pitch the way the board writes it, so a fret says the note its mark shows. */
export function useFretboardLabels(spell: (pitch: number) => string) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { display, spoken } = useNoteNames();

  const stringNames = OPEN_STRING_NAMES.map((name) => displayStringName(name, locale));

  function stringLabel(stringIndex: number): string {
    if (stringIndex === 0) {
      return t("Low E string");
    }

    if (stringIndex === GUITAR_TUNING.length - 1) {
      return t("High E string");
    }

    return t("{note} string", { note: stringNames[stringIndex] ?? "" });
  }

  function positionLabel(fret: number | null, midi: number | null): string {
    if (fret === null || midi === null) {
      return t("Not played");
    }

    const note = spoken(spell(midi));

    return fret === 0
      ? t("Open, {note}", { note })
      : t("Fret {fret}, {note}", { fret: String(fret), note });
  }

  function nameOf(midi: number): string {
    return display(spell(midi));
  }

  return { nameOf, positionLabel, stringLabel, stringNames };
}
