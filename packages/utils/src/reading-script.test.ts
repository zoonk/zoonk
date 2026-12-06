import { describe, expect, it } from "vitest";
import { SUPPORTED_LOCALES } from "./locale";
import {
  createReadingScriptReplacer,
  findOtherScriptTwins,
  getReadingScripts,
  getScriptChoices,
  getStoredScript,
  inReadingScript,
  isReadingScriptOf,
  listOtherScriptWords,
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

  it("keeps a link's address as written and converts its text", () => {
    expect(
      toSerbianLatin("Види [речник](https://example.org/речник) и https://речник.срб/реч."),
    ).toBe("Vidi [rečnik](https://example.org/речник) i https://речник.срб/реч.");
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

describe(getScriptChoices, () => {
  it("names each script in the learner's language with a greeting written in it", () => {
    expect(getScriptChoices({ language: "sr", userLanguage: "en" })).toStrictEqual([
      { code: "Cyrl", name: "Cyrillic", sample: "Здраво" },
      { code: "Latn", name: "Latin", sample: "Zdravo" },
    ]);
  });

  it("offers nothing for a language written one way", () => {
    expect(getScriptChoices({ language: "ru", userLanguage: "en" })).toStrictEqual([]);
  });
});

describe("learner languages", () => {
  it("are never read in two scripts, so converting a read never touches their text", () => {
    expect(SUPPORTED_LOCALES.filter((locale) => getStoredScript(locale) !== null)).toStrictEqual(
      [],
    );
  });
});

function streamed(pieces: string[], script: "Cyrl" | "Latn"): string[] {
  const replacer = createReadingScriptReplacer({ language: "sr", script });
  return [...pieces.map((piece) => replacer.push(piece)), replacer.end()];
}

describe(createReadingScriptReplacer, () => {
  it("writes a capital digraph by the letter after it, even across pieces", () => {
    expect(streamed(["Љ", "убљана и Љ", "У", "Б"], "Latn").join("")).toBe("Ljubljana i LJUB");
  });

  it("streams the same text the whole reply converts to", () => {
    const reply = "Добар дан! ЏЕП, Њујорк, ђак. [Речник](https://example.org/речник) www.реч.срб";
    const pieces = reply.split("");

    expect(streamed(pieces, "Latn").join("")).toBe(toSerbianLatin(reply));
  });

  it("passes text through for a reader of the stored script", () => {
    expect(streamed(["Добар ", "дан"], "Cyrl")).toStrictEqual(["Добар ", "дан", ""]);
  });
});

describe(listOtherScriptWords, () => {
  it("finds Latin words in Serbian, which is stored in Cyrillic", () => {
    expect(listOtherScriptWords({ language: "sr", text: "Добар дан, kako ste?" })).toStrictEqual([
      "kako",
      "ste?",
    ]);
  });

  it("leaves emails, links and acronyms in capitals as they are", () => {
    expect(
      listOtherScriptWords({
        language: "sr",
        text: "Пошаљи SMS на ana@primer.rs или отвори https://primer.rs/upis и zoonk.com, USB-C.",
      }),
    ).toStrictEqual([]);
  });

  it("finds nothing for a language written in one script", () => {
    expect(listOtherScriptWords({ language: "ru", text: "Привет, hello" })).toStrictEqual([]);
  });
});

describe(findOtherScriptTwins, () => {
  it("finds two different Serbian words that read the same in Latin", () => {
    expect(
      findOtherScriptTwins({ language: "sr", words: ["Ово", "је", "инјекција", "ињекција"] }),
    ).toStrictEqual(["инјекција", "ињекција"]);
  });

  it("allows the same word twice", () => {
    expect(
      findOtherScriptTwins({ language: "sr", words: ["Ово", "је", "чај", "и", "то", "је?"] }),
    ).toBeNull();
  });

  it("never compares words of a language written in one script", () => {
    expect(findOtherScriptTwins({ language: "ru", words: ["инјекција", "ињекција"] })).toBeNull();
  });
});
