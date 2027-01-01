import { useExtracted } from "next-intl";
import { nameChord } from "../_utils/music-notes";
import { useChordName, useNoteNames } from "../_utils/use-music-labels";

/** What a set of notes is called: its chord, or its notes where it makes none. */
export function useSoundName(spell: (pitch: number) => string) {
  const t = useExtracted();
  const chordName = useChordName();
  const { display } = useNoteNames();

  function listNotes(pitches: readonly number[]): string {
    return pitches.map((pitch) => display(spell(pitch))).join(", ");
  }

  function nameOf(pitches: readonly number[]): string {
    const chord = nameChord(pitches);

    if (chord) {
      return chordName(chord.root, chord.quality);
    }

    return pitches.length > 0
      ? listNotes(pitches)
      : t({
          description: "[music] No key or fret of an instrument is pressed yet.",
          message: "No notes yet",
        });
  }

  return { listNotes, nameOf };
}
