import { type ClipAddition, type ClipEnding } from "./hear-clip-ending";

/** Two listens, since one let a half-English "time" through that another caught (11 Oct 2026). */
export const PRONUNCIATION_LISTENS = 2;

/** How one listen heard a look-alike word: `noAnswer` can't overrule another listen. */
export type ClipReading = "native" | "nonNative" | "noAnswer";

export function isClipAddition(ending: ClipEnding): ending is ClipAddition {
  return ending === "sound" || ending === "speech";
}

/** What a clip's checks heard. */
export type ClipHearing = { ending: ClipEnding; readings: readonly ClipReading[] };

/**
 * `veto` when any listen heard the word's English reading; `added` when the clip says more than its
 * text. Either way another model gets a try, though the clip may still beat none
 * ({@link pickFallbackClip}). Shared by the in-memory voicing and the workflow's, so both keep and
 * reject the same clips.
 */
export function judgeClip({ ending, readings }: ClipHearing): "added" | "keep" | "veto" {
  if (readings.includes("nonNative")) {
    return "veto";
  }

  return isClipAddition(ending) ? "added" : "keep";
}

function countEnglishListens({ readings }: ClipHearing): number {
  return readings.filter((reading) => reading === "nonNative").length;
}

/**
 * When no clip passed, the one to keep anyway, since no audio is worse: the one the fewest listens
 * heard the English way, then one that says only its text, then the earliest. Listens disagree on
 * the same clip: on 23 Dec 2026, Flash Lite heard one Dutch word's clip as English in 5 of 5
 * listens where Gemini 3.8 Flash heard Dutch in 4 of 5, and production vetoed all three clips.
 */
export function pickFallbackClip<Clip>(
  hearings: readonly (ClipHearing & { clip: Clip })[],
): Clip | null {
  const [best] = hearings.toSorted(
    (first, second) =>
      countEnglishListens(first) - countEnglishListens(second) ||
      Number(isClipAddition(first.ending)) - Number(isClipAddition(second.ending)),
  );

  return best?.clip ?? null;
}
