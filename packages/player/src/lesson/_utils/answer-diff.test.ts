import { describe, expect, it } from "vitest";
import { diffAnswer, placeCorrections } from "./answer-diff";

describe(diffAnswer, () => {
  it("puts the learner's wrong word before the right one, inside the right sentence", () => {
    expect(
      diffAnswer({ answer: "Quero dois pão por favor", correct: "Quero dois pães, por favor." }),
    ).toStrictEqual([
      { kind: "same", text: "Quero dois " },
      { kind: "wrong", text: "pão" },
      { kind: "right", text: "pães," },
      { kind: "same", text: " por favor." },
    ]);
  });

  it("shows a word the learner left out and one they added", () => {
    expect(diffAnswer({ answer: "Eu quero muito pão", correct: "Eu não quero pão" })).toStrictEqual(
      [
        { kind: "same", text: "Eu " },
        { kind: "right", text: "não" },
        { kind: "same", text: " quero " },
        { kind: "wrong", text: "muito" },
        { kind: "same", text: " pão" },
      ],
    );
  });

  it("has no diff when only case and punctuation differ", () => {
    expect(
      diffAnswer({ answer: "dois pães por favor", correct: "Dois pães, por favor." }),
    ).toBeNull();
  });

  it("has no diff when the sentences share too little", () => {
    expect(diffAnswer({ answer: "Boa noite", correct: "Quero dois pães, por favor." })).toBeNull();
  });
});

describe(placeCorrections, () => {
  it("places each correction in the learner's sentence", () => {
    expect(
      placeCorrections({
        answer: "Dois pão, por favor.",
        corrections: [{ right: "pães", wrong: "pão" }],
      }),
    ).toStrictEqual([
      { kind: "same", text: "Dois " },
      { kind: "wrong", text: "pão" },
      { kind: "right", text: "pães" },
      { kind: "same", text: ", por favor." },
    ]);
  });

  it("gives up when a wrong part isn't in the sentence", () => {
    expect(
      placeCorrections({ answer: "Dois pão", corrections: [{ right: "pães", wrong: "pao" }] }),
    ).toBeNull();
  });
});
