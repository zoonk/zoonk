import { describe, expect, it } from "vitest";
import { matchSpokenAnswer } from "../spoken-answer-match";
import { TakeClips } from "./take-clips";

const language = "en";

function practice(expected: string, heard: string, transcript = heard) {
  const { words } = matchSpokenAnswer({ expected, heard, language });
  const clips = new TakeClips();

  clips.locate({
    language,
    recognized: matchSpokenAnswer({ expected, heard: transcript, language }).words,
    timings: transcript
      .split(" ")
      .map((text, index) => ({ endMs: (index + 1) * 400, startMs: index * 400, text })),
    transcript,
    words,
  });

  return clips
    .forWords(words.map((word) => ({ ...word, audioUrl: null, respelling: null, tip: null })))
    .flatMap((word) => word.takeClip ?? []);
}

describe(TakeClips, () => {
  it("isolates substitutions up to the exact boundaries of adjacent words", () => {
    expect(practice("Red blue green.", "Bed blue clean.")).toStrictEqual([
      { endMs: 400, startMs: 0 },
      { endMs: 1200, startMs: 800 },
    ]);

    expect(practice("Red blue green.", "Red glue green.")).toStrictEqual([
      { endMs: 800, startMs: 400 },
    ]);
  });

  it.each([
    ["red blue green", "red green", "red glue green"],
    ["red blue green", "red glue green", "red green"],
    ["red blue green", "red glue green", "red glue the green"],
    ["red blue green", "red glue green", "red true green"],
    ["red blue blue", "red glue blue", "red glue blue"],
    ["red blue green", "red red green", "red red green"],
    ["red blue green", "red green blue", "red green blue"],
  ])("omits uncertain cuts for %s heard as %s and %s", (expected, heard, transcript) => {
    expect(practice(expected, heard, transcript)).toStrictEqual([]);
  });
});
