import { describe, expect, it } from "vitest";
import { anyOrder } from "../../_test-utils/any-order";
import {
  type DistractorWord,
  buildDistractorWordLookup,
  buildTranslationOptions,
} from "./translation-options";

function makeDistractorWord(overrides: Partial<DistractorWord> = {}): DistractorWord {
  return { audioUrl: null, id: "distractor-1", romanization: null, word: "café", ...overrides };
}

describe(buildTranslationOptions, () => {
  it("shows each distractor as written, with its own word's audio", () => {
    const distractorLookup = buildDistractorWordLookup([
      makeDistractorWord({ audioUrl: "/audio/esta-accent.mp3", id: "esta-accent", word: "está" }),
      makeDistractorWord({ audioUrl: "/audio/esta.mp3", id: "esta", word: "esta" }),
    ]);

    const options = buildTranslationOptions({
      distractorLookup,
      kind: "translation",
      word: {
        audioUrl: "/audio/es.mp3",
        distractors: ["está"],
        id: "word-1",
        romanization: null,
        translation: "is",
        word: "es",
      },
    });

    expect(options).toStrictEqual([
      { audioUrl: "/audio/es.mp3", id: "word-1", romanization: null, word: "es" },
      { audioUrl: "/audio/esta-accent.mp3", id: "esta-accent", romanization: null, word: "está" },
    ]);
  });

  it("shows a German option in the case it is spelled with", () => {
    const options = buildTranslationOptions({
      distractorLookup: new Map(),
      kind: "translation",
      word: {
        audioUrl: null,
        distractors: ["du", "ihr"],
        id: "word-1",
        romanization: null,
        translation: "meaning",
        word: "Sie",
      },
    });

    expect(anyOrder(options.map((option) => option.word))).toStrictEqual(
      anyOrder(["Sie", "du", "ihr"]),
    );
  });
});
