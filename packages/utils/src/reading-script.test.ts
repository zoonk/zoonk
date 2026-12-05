import { describe, expect, it } from "vitest";
import {
  getReadingScripts,
  getStoredScript,
  inReadingScript,
  isReadingScriptOf,
  toSerbianLatin,
} from "./reading-script";

describe(toSerbianLatin, () => {
  it("writes every Serbian Cyrillic letter in Latin", () => {
    expect(toSerbianLatin("абвгдђежзијклљмнњопрстћуфхцчџш")).toBe(
      "abvgdđežzijklljmnnjoprstćufhcčdžš",
    );
  });

  it("capitalizes only the first letter of a capital digraph in a word", () => {
    expect(toSerbianLatin("Љубљана, Њујорк и Џеп")).toBe("Ljubljana, Njujork i Džep");
  });

  it("writes a capital digraph in capitals inside a word in capitals", () => {
    expect(toSerbianLatin("ЉУБЉАНА и ЏЕП")).toBe("LJUBLJANA i DŽEP");
  });

  it("leaves Latin letters, digits and punctuation as they are", () => {
    expect(toSerbianLatin("Здраво, Ana! Имам 3 USB кабла.")).toBe("Zdravo, Ana! Imam 3 USB kabla.");
  });
});

describe(getReadingScripts, () => {
  it("offers Serbian in its stored Cyrillic first, then Latin", () => {
    expect(getReadingScripts("sr")).toStrictEqual(["Cyrl", "Latn"]);
    expect(getStoredScript("sr-RS")).toBe("Cyrl");
  });

  it("offers no choice for a language written in one script", () => {
    expect(getReadingScripts("ru")).toStrictEqual([]);
    expect(getStoredScript("zh")).toBeNull();
    expect(isReadingScriptOf("es", "Latn")).toBe(false);
  });
});

describe(inReadingScript, () => {
  it("converts Serbian for a Latin reader", () => {
    expect(inReadingScript({ language: "sr", script: "Latn", text: "Како си?" })).toBe("Kako si?");
  });

  it("keeps the stored text for a Cyrillic reader or a reader with no choice", () => {
    expect(inReadingScript({ language: "sr", script: "Cyrl", text: "Како си?" })).toBe("Како си?");
    expect(inReadingScript({ language: "sr", script: null, text: "Како си?" })).toBe("Како си?");
  });

  it("never converts another language's Cyrillic", () => {
    expect(inReadingScript({ language: "ru", script: "Latn", text: "Привет" })).toBe("Привет");
  });
});
