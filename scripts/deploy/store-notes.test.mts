import { expect, test } from "vitest";
import { type Notes, notesProblems, storeLanguages } from "./store-notes.mts";

function everyLanguage(store: "ios" | "android") {
  return Object.fromEntries(storeLanguages(store).map((key) => [key, "Lessons open faster."]));
}

function notes(): Notes {
  return { android: everyLanguage("android"), ios: everyLanguage("ios") };
}

test("takes a note in every language each store lists", () => {
  expect(notesProblems(notes())).toStrictEqual([]);
});

test("names what a store would refuse", () => {
  const { android, ios } = notes();

  expect(
    notesProblems({
      android: { ...android, "en-US": "a".repeat(501) },
      ios: { ...ios, "de-DE": " ", "pl-PL": "Hej" },
    }),
  ).toStrictEqual([
    "App Store has no de-DE note.",
    "App Store has no listing in pl-PL.",
    "Google Play's en-US note has 501 of 500 characters.",
  ]);
});
