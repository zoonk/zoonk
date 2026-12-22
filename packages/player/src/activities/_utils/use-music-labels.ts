"use client";

import {
  type ChordQuality,
  displayNoteName,
} from "@zoonk/core/library/activities/templates/_utils/music";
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

export function useChordName() {
  const t = useExtracted();
  const { display } = useNoteNames();

  return (root: string, quality: ChordQuality): string => {
    const note = display(root);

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

const CHORD_SUFFIX: Record<ChordQuality, string> = {
  augmented: "aug",
  diminished: "dim",
  dominant7: "7",
  major: "",
  major7: "maj7",
  minor: "m",
  minor7: "m7",
};

const NAMES_NOTES_IN_WORDS = new Set(["de", "pl"]);

/** "Em", as songbooks print it: chords go by letter even where notes are sung as syllables. */
export function useChordSymbol() {
  const locale = useAppLocale();
  const letters = NAMES_NOTES_IN_WORDS.has(locale) ? locale : "en";

  return (root: string, quality: ChordQuality): string =>
    `${displayNoteName(root, letters)}${CHORD_SUFFIX[quality]}`;
}

const LETTER_LOCALES = new Set(["de", "en", "pl"]);

/** What a singer sings: syllables in every language, since the key is the singer's own. */
export function useSungName() {
  const locale = useAppLocale();

  return (note: string): string => {
    const syllable = displayNoteName(note, LETTER_LOCALES.has(locale) ? "it" : locale);
    return locale === "en" ? syllable.replace("Si", "Ti") : syllable;
  };
}
