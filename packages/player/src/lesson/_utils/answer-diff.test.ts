import { describe, expect, it } from "vitest";
import { diffAnswer, placeCorrections } from "./answer-diff";

describe(diffAnswer, () => {
  it("puts the learner's wrong word before the right one, inside the right sentence", () => {
    expect(
      diffAnswer({ answer: "Quero dois pão por favor", correct: "Quero dois pães, por favor." }),
    ).toStrictEqual([
      { kind: "same", text: "Quero dois " },
      { kind: "wrong", text: "pão" },
      { kind: "right", text: "pães" },
      { kind: "same", text: ", por favor." },
    ]);
  });

  it("keeps the punctuation at a changed word's ends out of what is struck and fixed", () => {
    expect(
      diffAnswer({
        answer: "The electron is drawn as a orbit.",
        correct: "The electron is drawn as a cloud.",
      }),
    ).toStrictEqual([
      { kind: "same", text: "The electron is drawn as a " },
      { kind: "wrong", text: "orbit" },
      { kind: "right", text: "cloud" },
      { kind: "same", text: "." },
    ]);

    expect(
      diffAnswer({
        answer: "Quando chove o ônibus chegou.",
        correct: "“Quando chovia, o ônibus chegou.”",
      }),
    ).toStrictEqual([
      { kind: "same", text: "“Quando " },
      { kind: "wrong", text: "chove" },
      { kind: "right", text: "chovia" },
      { kind: "same", text: ", o ônibus chegou.”" },
    ]);
  });

  it("shows a missing mark that stands alone as added", () => {
    expect(
      diffAnswer({
        answer: "Bonjour je m'appele Marie et toi",
        correct: "Bonjour ! Je m'appelle Marie, et toi ?",
      }),
    ).toStrictEqual([
      { kind: "same", text: "Bonjour " },
      { kind: "right", text: "!" },
      { kind: "same", text: " Je " },
      { kind: "wrong", text: "m'appele" },
      { kind: "right", text: "m'appelle" },
      { kind: "same", text: " Marie, et toi " },
      { kind: "right", text: "?" },
    ]);

    expect(
      diffAnswer({ answer: "Bonjour m'appelle Marie", correct: "Bonjour ! Je m'appelle Marie" }),
    ).toStrictEqual([
      { kind: "same", text: "Bonjour " },
      { kind: "right", text: "! Je" },
      { kind: "same", text: " m'appelle Marie" },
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

  it("marks a short word where it stands alone, not inside another word", () => {
    expect(
      placeCorrections({ answer: "I ate a apple.", corrections: [{ right: "an", wrong: "a" }] }),
    ).toStrictEqual([
      { kind: "same", text: "I ate " },
      { kind: "wrong", text: "a" },
      { kind: "right", text: "an" },
      { kind: "same", text: " apple." },
    ]);

    expect(
      placeCorrections({
        answer: "Say you’re late, so you job waits.",
        corrections: [{ right: "your", wrong: "you" }],
      }),
    ).toContainEqual({ kind: "same", text: "Say you’re late, so " });

    expect(
      placeCorrections({
        answer: "私は犬が好きです。",
        corrections: [{ right: "猫", wrong: "犬" }],
      }),
    ).toContainEqual({ kind: "wrong", text: "犬" });
  });

  it("leaves a wrong part's punctuation in the sentence unless the fix changes it", () => {
    expect(
      placeCorrections({
        answer: "Quero dois pão, por fabor.",
        corrections: [
          { right: "pães,", wrong: "pão," },
          { right: "favor!", wrong: "fabor." },
        ],
      }),
    ).toStrictEqual([
      { kind: "same", text: "Quero dois " },
      { kind: "wrong", text: "pão" },
      { kind: "right", text: "pães" },
      { kind: "same", text: ", por " },
      { kind: "wrong", text: "fabor" },
      { kind: "right", text: "favor" },
      { kind: "same", text: "!" },
    ]);
  });

  it("leaves a word that differs only in case or punctuation unstruck, as grading does", () => {
    expect(
      placeCorrections({
        answer: "there is two bedrooms",
        corrections: [{ right: "There are two bedrooms.", wrong: "there is two bedrooms" }],
      }),
    ).toStrictEqual([
      { kind: "same", text: "There " },
      { kind: "wrong", text: "is" },
      { kind: "right", text: "are" },
      { kind: "same", text: " two bedrooms." },
    ]);
  });

  it("keeps the spaces at a correction's ends in the sentence", () => {
    expect(
      placeCorrections({
        answer: "There is two rooms.",
        corrections: [{ right: "are ", wrong: "is " }],
      }),
    ).toStrictEqual([
      { kind: "same", text: "There " },
      { kind: "wrong", text: "is" },
      { kind: "right", text: "are" },
      { kind: "same", text: " two rooms." },
    ]);
  });

  it("narrows a change in a script written without spaces to the characters that differ", () => {
    expect(
      placeCorrections({
        answer: "私は犬が好きです。",
        corrections: [{ right: "私は猫が好きです。", wrong: "私は犬が好きです。" }],
      }),
    ).toStrictEqual([
      { kind: "same", text: "私は" },
      { kind: "wrong", text: "犬" },
      { kind: "right", text: "猫" },
      { kind: "same", text: "が好きです。" },
    ]);
  });

  it("marks only the words a wide correction changes", () => {
    expect(
      placeCorrections({
        answer: "There is two bedroom and there are a big kitchen.",
        corrections: [
          { right: "There are two bedrooms", wrong: "There is two bedroom" },
          { right: "there is a big kitchen", wrong: "there are a big kitchen" },
        ],
      }),
    ).toStrictEqual([
      { kind: "same", text: "There " },
      { kind: "wrong", text: "is" },
      { kind: "right", text: "are" },
      { kind: "same", text: " two " },
      { kind: "wrong", text: "bedroom" },
      { kind: "right", text: "bedrooms" },
      { kind: "same", text: " and there " },
      { kind: "wrong", text: "are" },
      { kind: "right", text: "is" },
      { kind: "same", text: " a big kitchen." },
    ]);
  });

  it("gives up when a wrong part isn't in the sentence", () => {
    expect(
      placeCorrections({ answer: "Dois pão", corrections: [{ right: "pães", wrong: "pao" }] }),
    ).toBeNull();
  });
});
