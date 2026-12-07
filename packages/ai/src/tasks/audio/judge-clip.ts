import { type ClipAddition, type ClipEnding } from "./hear-clip-ending";

/** Two listens, since one let a half-English "time" through that another caught (11 Oct 2026). */
export const PRONUNCIATION_LISTENS = 2;

/** How one listen heard a look-alike word: `noAnswer` can't overrule another listen. */
export type ClipReading = "native" | "nonNative" | "noAnswer";

export function isClipAddition(ending: ClipEnding): ending is ClipAddition {
  return ending === "sound" || ending === "speech";
}

/**
 * `veto` when any listen heard the word's English reading; `added` when the clip says more than its
 * text, so another model gets a try, though the clip still beats none. Shared by the in-memory
 * voicing and the workflow's, so both keep and reject the same clips.
 */
export function judgeClip({
  ending,
  readings,
}: {
  ending: ClipEnding;
  readings: readonly ClipReading[];
}): "added" | "keep" | "veto" {
  if (readings.includes("nonNative")) {
    return "veto";
  }

  return isClipAddition(ending) ? "added" : "keep";
}
