"use client";

import { type ChordQuality } from "@zoonk/core/library/activities/templates/_utils/music";
import {
  displayChordRoot,
  displayChordSymbol,
  displayNoteName,
  displayStringName,
  displaySungName,
} from "@zoonk/core/library/activities/templates/_utils/note-names";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

export function useNoteNames() {
  const t = useExtracted();
  const locale = useAppLocale();

  function display(name: string): string {
    return displayNoteName(name, locale);
  }

  function spoken(name: string): string {
    const shown = display(name);
    const letter = shown.replace(/[♯♭].*$/u, "");

    if (shown.includes("♯")) {
      return t("{note} sharp", { note: letter });
    }

    return shown.includes("♭") ? t("{note} flat", { note: letter }) : letter;
  }

  return { display, spoken };
}

/** What an open string is called, on the screen and read aloud. */
export function useStringName() {
  const locale = useAppLocale();
  return (note: string): string => displayStringName(note, locale);
}

export function useChordName() {
  const t = useExtracted();
  const locale = useAppLocale();

  return (root: string, quality: ChordQuality): string => {
    const note = displayChordRoot({ locale, quality, root });

    const names: Record<ChordQuality, string> = {
      augmented: t("{note} augmented", { note }),
      diminished: t("{note} diminished", { note }),
      dominant7: t("{note} dominant seventh", { note }),
      major: t("{note} major", { note }),
      major7: t("{note} major seventh", { note }),
      minor: t("{note} minor", { note }),
      minor7: t("{note} minor seventh", { note }),
    };

    return names[quality];
  };
}

export function useChordSymbol() {
  const locale = useAppLocale();

  return (root: string, quality: ChordQuality): string =>
    displayChordSymbol({ locale, quality, root });
}

export function useSungName() {
  const locale = useAppLocale();
  return (note: string): string => displaySungName(note, locale);
}
